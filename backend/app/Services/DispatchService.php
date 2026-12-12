<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Driver;
use Illuminate\Support\Collection;

/**
 * "Smart dispatch": ranks drivers for a booking.
 *
 * A driver is unavailable when inactive / on leave, when their licence has
 * expired by the pickup date, or when they already have a trip overlapping
 * this one (with a turnaround buffer). Available drivers are scored on:
 *  - already driving this vehicle model (+40)
 *  - fewest trips that day (load balancing, up to +25)
 *  - driver rating (up to +20)
 *  - having a comfortable gap before/after their neighbouring trips (+10)
 */
class DispatchService
{
    public const BUFFER_MINUTES = 60;

    /** Active trips of a driver that overlap [start, end] (with buffer), excluding one booking. */
    public function conflicts(int $driverId, Booking $booking): Collection
    {
        [$start, $end] = $this->window($booking);

        return Booking::where('driver_id', $driverId)
            ->where('id', '!=', $booking->id)
            ->whereIn('status', Booking::ACTIVE_STATUSES)
            ->where('pickup_at', '<', $end)
            // Trips without an end time last hours, so 3 days back is plenty; long rentals are matched by their end.
            ->where(fn ($q) => $q->where('pickup_at', '>', $start->copy()->subDays(3))->orWhere('return_at', '>', $start))
            ->get()
            ->filter(fn (Booking $b) => $b->endsAt()->gt($start))
            ->values();
    }

    /** Why this driver should not take the trip, apart from overlapping jobs. */
    public function personalBlockers(Driver $d, Booking $booking): array
    {
        $blockers = [];
        if ($d->status === 'off') {
            $blockers[] = 'ลางาน/หยุด';
        }
        if ($d->license_expiry && $d->license_expiry->lt($booking->pickup_at->copy()->startOfDay())) {
            $blockers[] = 'ใบขับขี่หมดอายุ';
        }
        // "พร้อมรับงาน" switch in the Driver Portal applies to today's trips.
        if (! $d->is_available && $booking->pickup_at->copy()->timezone(config('app.timezone'))->isToday()) {
            $blockers[] = 'ปิดรับงานอยู่ (Driver Portal)';
        }

        return $blockers;
    }

    public function suggest(Booking $booking): array
    {
        $drivers = Driver::with('vehicle:id,brand,model')->where('status', '!=', 'inactive')->get();
        $day = $booking->pickup_at->copy()->timezone(config('app.timezone'));
        $dayTrips = Booking::whereIn('status', Booking::ACTIVE_STATUSES)
            ->whereNotNull('driver_id')
            ->whereBetween('pickup_at', [$day->copy()->startOfDay(), $day->copy()->endOfDay()])
            ->where('id', '!=', $booking->id)
            ->get()
            ->groupBy('driver_id');

        return $drivers->map(function (Driver $d) use ($booking, $dayTrips) {
            $reasons = [];
            $blockers = $this->personalBlockers($d, $booking);
            $conflicts = $this->conflicts($d->id, $booking);
            foreach ($conflicts as $c) {
                $blockers[] = "ติดงาน {$c->code} ".$c->pickup_at->timezone(config('app.timezone'))->format('H:i').'–'.$c->endsAt()->timezone(config('app.timezone'))->format('H:i');
            }

            $score = 0;
            if ($d->vehicle_id === $booking->vehicle_id) {
                $score += 40;
                $reasons[] = 'ประจำรถรุ่นนี้'.($d->plate_no ? " ({$d->plate_no})" : '');
            }
            $trips = $dayTrips->get($d->id)?->count() ?? 0;
            $score += max(0, 25 - $trips * 8);
            $reasons[] = $trips === 0 ? 'ยังไม่มีงานวันนี้' : "มีงานวันนี้ {$trips} งาน";
            $score += (int) round(($d->rating ?? 4) * 4);
            if ($d->rating >= 4.8) {
                $reasons[] = 'คะแนน '.number_format($d->rating, 1);
            }
            if ($trips > 0 && ! $conflicts->count()) {
                $score += 10;
                $reasons[] = 'มีเวลาพักระหว่างงานพอ';
            }
            if (in_array($d->id, $booking->declined_driver_ids ?? [], true)) {
                $score -= 40;
                $reasons[] = 'เคยปฏิเสธ/ไม่ตอบรับงานนี้';
            }
            if (! $d->user_id) {
                $reasons[] = 'ไม่มีบัญชี Driver Portal (ยืนยันทางโทรศัพท์)';
            }

            return [
                'driver_id' => $d->id,
                'name' => $d->name,
                'nickname' => $d->nickname,
                'phone' => $d->phone,
                'vehicle' => $d->vehicle?->name,
                'plate_no' => $d->plate_no,
                'available' => empty($blockers),
                'score' => empty($blockers) ? $score : 0,
                'reasons' => $reasons,
                'blockers' => $blockers,
                'trips_today' => $trips,
                'current' => $booking->driver_id === $d->id,
            ];
        })->sortBy([['available', 'desc'], ['score', 'desc']])->values()->all();
    }

    /** @return array{0: \Illuminate\Support\Carbon, 1: \Illuminate\Support\Carbon} */
    private function window(Booking $booking): array
    {
        return [
            $booking->pickup_at->copy()->subMinutes(self::BUFFER_MINUTES),
            $booking->endsAt()->addMinutes(self::BUFFER_MINUTES),
        ];
    }
}
