<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Setting;
use App\Models\WorkDay;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;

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

    /** A multi-day trip closed before this hour still belongs to the evening before, not to a new morning. */
    private const MORNING_HOUR = 5;

    private const RUNNING = ['started', 'arrived', 'picked_up', 'dropped_off'];

    /**
     * Keeps the driver's work days in step with their trips, so nobody clocks in or out by hand:
     *  - starting a trip opens the day of the pick-up, counted from the customer's pick-up time
     *    (or an earlier pick-up that day);
     *  - closing the last open trip of that day ends it at the closing time and works out
     *    regular time (first `regular_hours`) and OT (the rest);
     *  - a trip over several days is counted day by day (see shifts()), so the nights are not work time.
     */
    public static function syncTrip(Booking $b, string $step): void
    {
        if (! $b->driver_id || ! in_array($step, ['started', 'closed'], true)) {
            return;
        }
        if ($step === 'started') {
            $start = self::local($b->pickup_at);
            $day = self::dayOf($b, $start);
            $day->fill(['clock_in' => self::earlier($day->clock_in, $start), 'clock_out' => null, 'status' => 'open'])->save();

            return;
        }

        $shifts = self::shifts($b, now(), true);
        $last = array_pop($shifts);
        self::finishDays($b, $shifts);
        $day = self::dayOf($b, $last);
        $day->clock_in = self::earlier($day->clock_in, $last);
        // Another trip of the same day still running: the day stays open until that one closes.
        $stillOpen = Booking::where('driver_id', $b->driver_id)->where('id', '!=', $b->id)
            ->whereBetween('pickup_at', [$last->copy()->startOfDay(), $last->copy()->endOfDay()])
            ->whereIn('status', Booking::ACTIVE_STATUSES)->whereIn('trip_status', self::RUNNING)->exists();
        if ($stillOpen) {
            $day->save();

            return;
        }
        $day->clock_out = now()->max($day->clock_in); // ended before the pick-up time: no work time
        self::settle($day, $b->rental_type === 'daily')->save();
    }

    /** The office cancelled or completed a trip that was under way, or gave it to another driver: the driver's work on it ends now. */
    public static function endRunningTrip(Booking $b): void
    {
        if (in_array($b->trip_status, self::RUNNING, true)) {
            self::syncTrip($b, 'closed');
        }
    }

    /**
     * Trips over several days that are still running: ends the days that have passed and opens today.
     * Runs from the scheduler and whenever work days are read. A day that already ended is never changed.
     */
    public static function rollOver(?int $driverId = null): void
    {
        Booking::with('driver')->whereNotNull('driver_id')->when($driverId, fn ($q) => $q->where('driver_id', $driverId))
            ->whereIn('trip_status', self::RUNNING)->whereIn('status', Booking::ACTIVE_STATUSES)
            ->whereNotNull('return_at')->where('pickup_at', '<=', now()->subDay())
            ->get()->each(function (Booking $b) {
                $shifts = self::shifts($b, now());
                $today = array_pop($shifts);
                self::finishDays($b, $shifts);
                $day = self::dayOf($b, $today);
                if (! $day->clock_in) {
                    $day->fill(['clock_in' => $today, 'status' => 'open'])->save();
                }
            });
    }

    /**
     * When the driver started work on each day of a trip, up to $at. Every day starts at the pick-up's time of day.
     * One-way trips and hourly rentals within 24 hours are one continuous shift, also past midnight.
     *
     * @return non-empty-list<Carbon>
     */
    private static function shifts(Booking $b, CarbonInterface $at, bool $closed = false): array
    {
        $start = self::local($b->pickup_at);
        $at = self::local($at);
        $shifts = [$start];
        if (! $b->return_at || ($b->rental_type !== 'daily' && $at->lte($start->copy()->addDay()))) {
            return $shifts;
        }
        for ($next = $start->copy()->addDay(); $next->lte($at); $next = $next->copy()->addDay()) {
            $shifts[] = $next;
        }
        // The last day ended before its usual start hour, e.g. an early ride to the airport: a short day without OT.
        if ($closed && $at->hour >= self::MORNING_HOUR && $at->gt(end($shifts)->copy()->endOfDay())) {
            $shifts[] = $at->copy()->subMinutes(self::regularMinutes())->max($at->copy()->startOfDay());
        }

        return $shifts;
    }

    /** Ends the earlier days of a longer trip after the regular hours; staff can correct the time when they approve. */
    private static function finishDays(Booking $b, array $shifts): void
    {
        foreach ($shifts as $start) {
            $day = self::dayOf($b, $start);
            if ($day->clock_out) {
                continue;
            }
            $day->clock_in = self::earlier($day->clock_in, $start);
            $day->clock_out = $start->copy()->addMinutes(self::regularMinutes())->min($start->copy()->addDay()->startOfDay());
            self::settle($day, $b->rental_type === 'daily')->save();
        }
    }

    private static function dayOf(Booking $b, Carbon $date): WorkDay
    {
        $day = WorkDay::firstOrCreate(['driver_id' => $b->driver_id, 'work_date' => $date->toDateString()], ['status' => 'open']);
        $day->vehicle_id ??= $b->driver?->vehicle_id;
        $day->plate_no ??= $b->driver?->plate_no;

        return $day;
    }

    private static function local(CarbonInterface $t): Carbon
    {
        return Carbon::instance($t)->timezone(config('app.timezone'));
    }

    private static function earlier(?CarbonInterface $a, CarbonInterface $b): CarbonInterface
    {
        return $a && $a->lte($b) ? $a : $b;
    }

    private static function regularMinutes(): int
    {
        return (int) round(((float) self::get()['regular_hours']) * 60);
    }

    /** Hours and pay so far of a day still open. A trip that goes on tomorrow does not earn OT today. Nothing is saved. */
    public static function preview(WorkDay $day): WorkDay
    {
        $day = clone $day;
        $tomorrow = $day->work_date->copy()->addDay()->startOfDay();
        $goesOn = Booking::where('driver_id', $day->driver_id)->whereIn('trip_status', self::RUNNING)->where('rental_type', 'daily')
            ->where('pickup_at', '<', $tomorrow)->where('return_at', '>=', $tomorrow->copy()->addHours(self::MORNING_HOUR))->exists();
        $day->clock_out = $goesOn ? now()->min($day->clock_in->copy()->addMinutes(self::regularMinutes())) : now();

        return self::settle($day);
    }

    /** Fills regular/OT minutes, OT pay and allowance for a finished day. $allowance: the day earns it whatever its trips are. */
    public static function settle(WorkDay $day, bool $allowance = false): WorkDay
    {
        $r = self::get();
        $worked = $day->workedMinutes();
        $regularCap = self::regularMinutes();
        $regular = min($worked, $regularCap);
        $ot = max(0, $worked - $regularCap);

        [$from, $to] = [$day->work_date->copy()->startOfDay(), $day->work_date->copy()->endOfDay()];
        $longTrip = $allowance || Booking::where('driver_id', $day->driver_id)
            ->whereIn('status', [...Booking::ACTIVE_STATUSES, Booking::STATUS_COMPLETED])
            ->where(fn ($q) => $q
                ->where(fn ($x) => $x->whereBetween('pickup_at', [$from, $to])->where(fn ($y) => $y->where('distance_km', '>=', (float) $r['allowance_min_km'])->orWhere('rental_type', 'daily')))
                ->orWhere(fn ($x) => $x->where('rental_type', 'daily')->whereNotNull('trip_status')->where('pickup_at', '<', $from)->where('return_at', '>=', $from)))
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
