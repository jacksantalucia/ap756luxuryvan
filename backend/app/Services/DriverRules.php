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
