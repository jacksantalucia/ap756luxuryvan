<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\Vehicle;

/**
 * DEMO only: tops up this month's bookings per vehicle so the dashboard chart
 * "รถที่ถูกจองเดือนนี้" shows the counts below. Adds demo bookings (demo customers,
 * demo payments marked "DMX-") until each vehicle reaches its target; never removes
 * or changes existing bookings, so running it again adds nothing once targets are met.
 *
 *   php artisan db:seed --class=DemoFleetMixSeeder     (local / demo database only)
 */
class DemoFleetMixSeeder extends DemoRevenueSeeder
{
    /** slug => bookings created this month (not cancelled or expired). */
    private const TARGETS = [
        'toyota-alphard-40' => 38,
        'toyota-alphard-30' => 25,
        'mercedes-benz-e-class-saloon' => 18,
    ];

    public function run(): void
    {
        if (app()->isProduction()) {
            $this->command?->error('Demo data is not added in production.');

            return;
        }
        $make = $this->maker();
        if (! $make) {
            return;
        }
        $now = now(config('app.timezone'));
        $monthStart = $now->copy()->startOfMonth();
        $span = max(60, (int) $monthStart->diffInMinutes($now));

        foreach (self::TARGETS as $slug => $target) {
            $vehicle = Vehicle::where('slug', $slug)->first();
            if (! $vehicle) {
                $this->command?->warn("No vehicle {$slug}, skipped.");

                continue;
            }
            $count = fn () => Booking::where('vehicle_id', $vehicle->id)->where('created_at', '>=', $monthStart)
                ->whereNotIn('status', [Booking::STATUS_EXPIRED, Booking::STATUS_CANCELLED])->count();
            // Some demo trips come out cancelled, so loop on the live count (with a safety cap).
            for ($guard = 0; $count() < $target && $guard < $target * 3; $guard++) {
                $created = $monthStart->copy()->addMinutes(mt_rand(0, $span - 30));
                $make($created, $created->copy()->startOfDay()->addDays(mt_rand(0, 16)), true, $vehicle);
            }
            $this->command?->info("{$vehicle->brand} {$vehicle->model}: {$count()} bookings this month");
        }
    }
}
