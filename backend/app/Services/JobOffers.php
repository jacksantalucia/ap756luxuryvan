<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\Driver;
use Illuminate\Support\Facades\DB;

/**
 * Assigning a trip "offers" it to the driver. A driver with a Driver Portal
 * account must accept within driver_rules.offer_minutes; declining or letting
 * it expire sends the trip back to "unassigned" in Smart Dispatch. Drivers
 * without an account are treated as accepted (dispatch confirms by phone).
 */
class JobOffers
{
    public function offer(Booking $booking, ?Driver $driver): void
    {
        if ($booking->driver_id !== $driver?->id) {
            DriverRules::endRunningTrip($booking); // for the driver who had it until now
        }
        if (! $driver) {
            $booking->update(['driver_id' => null, 'assigned_at' => null, 'driver_response' => null, 'offer_expires_at' => null]);

            return;
        }
        $driver->loadMissing('user');
        $viaPortal = $driver->hasPortalAccess();
        $booking->update([
            'driver_id' => $driver->id,
            'assigned_at' => now(),
            'driver_response' => $viaPortal ? 'pending' : 'accepted',
            'offer_expires_at' => $viaPortal ? now()->addMinutes((int) DriverRules::get()['offer_minutes']) : null,
            'declined_driver_ids' => array_values(array_diff($booking->declined_driver_ids ?? [], [$driver->id])),
        ]);
    }

    /** Accept or decline; returns the fresh booking. */
    public function respond(Booking $booking, Driver $driver, bool $accept): Booking
    {
        $late = false;
        $result = DB::transaction(function () use ($booking, $driver, $accept, &$late) {
            $b = Booking::whereKey($booking->id)->lockForUpdate()->first();
            abort_unless($b->driver_id === $driver->id, 404);
            abort_if($b->driver_response !== 'pending', 422, $b->driver_response === 'accepted' ? 'รับงานนี้แล้ว' : 'งานนี้ไม่ได้รอการตอบรับ');
            abort_unless(in_array($b->status, Booking::ACTIVE_STATUSES, true), 422, 'งานนี้ถูกยกเลิกแล้ว');
            if ($b->offer_expires_at && $b->offer_expires_at->isPast()) {
                $this->release($b, 'expired', $driver);
                $late = true; // reported after the commit: aborting here would undo the release

                return $b;
            }

            if ($accept) {
                $b->update(['driver_response' => 'accepted', 'offer_expires_at' => null]);
                ActivityLog::record('driver.job_accepted', $b, "{$driver->name} รับงาน");
            } else {
                $this->release($b, 'declined', $driver);
            }

            return $b->fresh();
        });
        abort_if($late, 422, 'หมดเวลาตอบรับงานนี้แล้ว');

        return $result;
    }

    /** Releases expired offers (scheduler + whenever dispatch/portal data is read). */
    public function expireStale(): int
    {
        $n = 0;
        $ids = Booking::where('driver_response', 'pending')->where('offer_expires_at', '<', now())->pluck('id');
        foreach ($ids as $id) {
            // Check again under a lock: the driver may accept, or another request may release it, at the same moment.
            DB::transaction(function () use ($id, &$n) {
                $b = Booking::whereKey($id)->where('driver_response', 'pending')->where('offer_expires_at', '<', now())->lockForUpdate()->first();
                if ($b) {
                    $this->release($b, 'expired', Driver::find($b->driver_id));
                    $n++;
                }
            });
        }

        return $n;
    }

    private function release(Booking $b, string $why, ?Driver $driver): void
    {
        $b->update([
            'driver_id' => null,
            'assigned_at' => null,
            'driver_response' => $why,
            'offer_expires_at' => null,
            'declined_driver_ids' => array_values(array_unique([...($b->declined_driver_ids ?? []), ...($driver ? [$driver->id] : [])])),
        ]);
        ActivityLog::create([
            'user_id' => request()?->user()?->id,
            'action' => $why === 'declined' ? 'driver.job_declined' : 'dispatch.offer_expired',
            'subject_type' => 'Booking',
            'subject_id' => $b->id,
            'description' => ($driver?->name ?? 'คนขับ').($why === 'declined' ? ' ปฏิเสธงาน' : ' ไม่ตอบรับภายในเวลา').' · งานกลับไปรอมอบหมาย',
            'ip' => request()?->ip(),
        ]);
    }
}
