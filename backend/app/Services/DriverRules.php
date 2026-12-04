<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Setting;
use App\Models\WorkDay;

/**
 * Company rules for drivers (editable in the back office, Setting "driver_rules"):
 * job-offer timeout, regular hours, OT rate and the out-of-town allowance.
 */
class DriverRules
{
    public static function get(): array
    {
        return Setting::get('driver_rules');
    }

    /**
     * Keeps the driver's work day in step with their trips, so nobody clocks in or out by hand:
     *  - starting a trip opens the day of the pick-up, counted from the customer's pick-up time
     *    (or an earlier pick-up that day);
     *  - closing the last open trip of that day ends it at the closing time and works out
     *    regular time (first `regular_hours`) and OT (the rest).
     */
    public static function syncTrip(Booking $b, string $step): void
    {
        if (! $b->driver_id || ! in_array($step, ['started', 'closed'], true)) {
            return;
        }
        $tz = config('app.timezone');
        $date = $b->pickup_at->copy()->timezone($tz)->toDateString();
        $day = WorkDay::firstOrNew(['driver_id' => $b->driver_id, 'work_date' => $date]);
        $driver = $b->driver;
        $day->vehicle_id ??= $driver?->vehicle_id;
        $day->plate_no ??= $driver?->plate_no;
        if (! $day->clock_in || $b->pickup_at->lt($day->clock_in)) {
            $day->clock_in = $b->pickup_at;
        }

        if ($step === 'started') {
            $day->fill(['clock_out' => null, 'status' => 'open'])->save();

            return;
        }

        // Another trip of the same day still running: the day stays open until that one closes.
        $dayStart = $b->pickup_at->copy()->timezone($tz)->startOfDay();
        $stillOpen = Booking::where('driver_id', $b->driver_id)->where('id', '!=', $b->id)
            ->whereBetween('pickup_at', [$dayStart, $dayStart->copy()->endOfDay()])
            ->whereIn('trip_status', ['started', 'arrived', 'picked_up', 'dropped_off'])->exists();
        if ($stillOpen) {
            $day->save();

            return;
        }
        $day->clock_out = now();
        self::settle($day)->save();
    }

    /** Fills regular/OT minutes, OT pay and allowance for a finished day. */
    public static function settle(WorkDay $day): WorkDay
    {
        $r = self::get();
        $worked = $day->workedMinutes();
        $regularCap = (int) round(((float) $r['regular_hours']) * 60);
        $regular = min($worked, $regularCap);
        $ot = max(0, $worked - $regularCap);

        $longTrip = Booking::where('driver_id', $day->driver_id)
            ->whereIn('status', [...Booking::ACTIVE_STATUSES, Booking::STATUS_COMPLETED])
            ->whereBetween('pickup_at', [$day->work_date->copy()->startOfDay(), $day->work_date->copy()->endOfDay()])
            ->where(fn ($q) => $q->where('distance_km', '>=', (float) $r['allowance_min_km'])->orWhere('rental_type', 'daily'))
            ->exists();

        $day->fill([
            'regular_minutes' => $regular,
            'ot_minutes' => $ot,
            'ot_amount' => (int) round($ot / 60 * (float) $r['ot_rate']),
            'allowance' => $longTrip ? (int) $r['allowance'] : 0,
        ]);
        // Nothing to pay → no approval needed.
        $day->status = ($day->ot_amount + $day->allowance) > 0 ? 'pending' : 'approved';

        return $day;
    }
}
