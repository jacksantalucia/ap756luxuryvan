<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\Customer;
use App\Models\Driver;
use App\Models\Expense;
use App\Models\Payment;
use App\Models\Vehicle;
use App\Services\PricingService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * Extra DEMO data so every dashboard chart has something to show:
 *  - a busy current month (~60 bookings created since the 1st, most paid),
 *  - completed trips for the earlier months of the 6-month chart that have no data yet,
 *  - this month's running costs (fuel, tolls, salaries, rent, ads).
 * Uses the "demo" customers and drivers from DemoDataSeeder, skips the customer
 * notifications (no chats are created). Safe to run again: the current month is seeded once
 * (payments are marked "DMX-") and an earlier month only while it has fewer than 15 bookings.
 *
 *   php artisan db:seed --class=DemoDataSeeder     (first, if not done yet)
 *   php artisan db:seed --class=DemoRevenueSeeder
 */
class DemoRevenueSeeder extends Seeder
{
    protected const MARK = 'DMX-';

    public function run(): void
    {
        $make = $this->maker();
        if (! $make) {
            return;
        }
        $drivers = Driver::where('status', 'active')->get();
        $now = now(config('app.timezone'));
        $monthStart = $now->copy()->startOfMonth();

        // 1) Busy current month: ~60 bookings created between the 1st and now (once per month).
        $monthDone = Payment::where('reference_id', 'like', self::MARK.'%')->where('created_at', '>=', $monthStart)->exists();
        $span = max(60, $monthStart->diffInMinutes($now));
        for ($i = 0; ! $monthDone && $i < 60; $i++) {
            $created = $monthStart->copy()->addMinutes(mt_rand(0, (int) $span - 30));
            $pickup = $created->copy()->startOfDay()->addDays(mt_rand(0, 16));
            $make($created, $pickup, true);
        }

        // 2) Earlier months of the 6-month chart that have no bookings yet: completed trips, growing towards now.
        for ($m = 5; $m >= 1; $m--) {
            $from = $monthStart->copy()->subMonthsNoOverflow($m);
            $to = $from->copy()->endOfMonth();
            if (Booking::whereBetween('created_at', [$from, $to])->count() >= 15) {
                continue; // month already has enough trips
            }
            $n = 22 + (5 - $m) * 7;
            for ($i = 0; $i < $n; $i++) {
                $pickup = $from->copy()->addDays(mt_rand(1, $from->daysInMonth - 1));
                $created = $pickup->copy()->subDays(mt_rand(1, 6))->setTime(mt_rand(8, 21), mt_rand(0, 59));
                if ($created->lt($from)) {
                    $created = $from->copy()->addHours(mt_rand(8, 20));
                }
                $make($created, $pickup, false);
            }
            foreach ($drivers as $drv) {
                Expense::create(['spent_on' => $from->toDateString(), 'category' => 'salary', 'description' => "เงินเดือนคนขับ {$drv->nickname}", 'amount' => 18000, 'driver_id' => $drv->id]);
            }
            Expense::create(['spent_on' => $from->toDateString(), 'category' => 'office', 'description' => 'ค่าเช่าสำนักงาน', 'amount' => 15000, 'withholding_tax' => 750, 'vendor' => 'บจก. อาคารสยาม']);
            Expense::create(['spent_on' => $from->copy()->addDays(14)->toDateString(), 'category' => 'fuel', 'description' => 'น้ำมันดีเซล (รวมทั้งเดือน)', 'amount' => mt_rand(28000, 42000), 'vendor' => 'PTT Station']);
        }

        // 3) This month's costs so far.
        if ($monthDone) {
            $this->command?->info('Current month already seeded — only thin earlier months were filled.');

            return;
        }
        foreach ($drivers as $drv) {
            Expense::firstOrCreate(['spent_on' => $monthStart->toDateString(), 'category' => 'salary', 'driver_id' => $drv->id], ['description' => "เงินเดือนคนขับ {$drv->nickname}", 'amount' => 18000]);
        }
        Expense::firstOrCreate(['spent_on' => $monthStart->toDateString(), 'category' => 'office', 'description' => 'ค่าเช่าสำนักงาน'], ['amount' => 15000, 'withholding_tax' => 750, 'vendor' => 'บจก. อาคารสยาม']);
        Expense::firstOrCreate(['spent_on' => $monthStart->toDateString(), 'category' => 'marketing', 'description' => 'โฆษณา Facebook / Google'], ['amount' => 8560, 'vat_amount' => 560, 'vendor' => 'Meta / Google']);
        for ($d = $monthStart->copy(); $d->lte($now); $d->addDay()) {
            for ($k = 0; $k < 3; $k++) {
                $amt = mt_rand(1200, 3500);
                Expense::create(['spent_on' => $d->toDateString(), 'category' => 'fuel', 'description' => 'เติมน้ำมันดีเซล', 'amount' => $amt, 'vat_amount' => (int) round($amt * 7 / 107),
                    'vendor' => ['PTT Station', 'Shell', 'Bangchak'][mt_rand(0, 2)], 'receipt_no' => 'RF'.mt_rand(100000, 999999), 'driver_id' => $drivers[mt_rand(0, $drivers->count() - 1)]->id]);
            }
            Expense::create(['spent_on' => $d->toDateString(), 'category' => 'toll', 'description' => 'ค่าทางด่วน/ที่จอดรถ', 'amount' => mt_rand(200, 900), 'vendor' => 'การทางพิเศษฯ']);
        }

        $rev = (int) Payment::where('status', Payment::STATUS_PAID)->where('paid_at', '>=', $monthStart)->sum('amount_satang') / 100;
        $this->command?->info('Demo revenue added. Money in this month: '.number_format($rev).' THB');
    }

    /**
     * Returns a function that creates one demo booking (with its demo payments), or null when the
     * demo customers/drivers are missing. Pass a vehicle to book that one instead of a random one.
     */
    protected function maker(): ?\Closure
    {
        $customers = Customer::whereJsonContains('tags', 'demo')->get();
        $drivers = Driver::where('status', 'active')->get();
        if ($customers->isEmpty() || $drivers->isEmpty()) {
            $this->command?->error('Run DemoDataSeeder first (needs demo customers and drivers).');

            return null;
        }

        mt_srand(2026);
        $now = now(config('app.timezone'));
        $vehicles = Vehicle::where('is_active', true)->get()->values();
        $pricing = new PricingService;
        $places = [
            ['ท่าอากาศยานสุวรรณภูมิ', 13.69, 100.7501], ['ท่าอากาศยานดอนเมือง', 13.9126, 100.6068], ['สยามพารากอน', 13.7468, 100.5350],
            ['โรงแรมแมนดาริน โอเรียนเต็ล', 13.7237, 100.5144], ['เซ็นทรัลพัทยา', 12.9346, 100.8832], ['หัวหิน มาร์เก็ตวิลเลจ', 12.5539, 99.9605],
            ['ไอคอนสยาม', 13.7266, 100.5103], ['เขาใหญ่ (โบนันซ่า)', 14.5354, 101.3796], ['ไบเทค บางนา', 13.6695, 100.6094],
        ];
        $hours = [5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 17, 19, 21];

        return function (Carbon $created, Carbon $pickup, bool $busyMonth, ?Vehicle $only = null) use ($customers, $drivers, $vehicles, $pricing, $places, $hours, $now) {
            $vehicle = $only ?? $vehicles[mt_rand(0, $vehicles->count() - 1)];
            $customer = $customers[mt_rand(0, $customers->count() - 1)];
            $service = ['airport', 'airport', 'business', 'private', 'airport'][mt_rand(0, 4)];
            $rental = $service === 'airport' ? 'transfer' : ['transfer', 'hourly', 'daily'][mt_rand(0, 2)];
            $from = $places[$service === 'airport' ? mt_rand(0, 1) : mt_rand(2, count($places) - 1)];
            do {
                $to = $places[mt_rand(0, count($places) - 1)];
            } while ($to === $from);
            $pickup->setTime($hours[mt_rand(0, count($hours) - 1)], [0, 15, 30, 45][mt_rand(0, 3)]);
            $return = match ($rental) {
                'hourly' => $pickup->copy()->addHours(mt_rand(4, 10)),
                'daily' => $pickup->copy()->addDays(mt_rand(1, 3))->setTime(18, 0),
                default => null,
            };
            $quote = $pricing->estimate($vehicle, $rental, $service, $pickup, $return, ['lat' => $from[1], 'lng' => $from[2]], ['lat' => $to[1], 'lng' => $to[2]]);

            $past = $pickup->lt($now);
            $roll = mt_rand(1, 100);
            $status = $past
                ? ($roll <= 90 ? Booking::STATUS_COMPLETED : Booking::STATUS_CANCELLED)
                : ($roll <= 10 ? Booking::STATUS_PENDING_PAYMENT : ($roll <= 40 ? Booking::STATUS_DEPOSIT_PAID : ($roll <= 70 ? Booking::STATUS_PAID : Booking::STATUS_CONFIRMED)));
            $confirmed = $status !== Booking::STATUS_PENDING_PAYMENT && ($past || mt_rand(1, 100) <= 70);
            $total = $quote['total'];
            $driver = in_array($status, [Booking::STATUS_COMPLETED, Booking::STATUS_CONFIRMED, Booking::STATUS_PAID], true) ? $drivers[mt_rand(0, $drivers->count() - 1)] : null;

            // No customer notifications for demo rows (they would fill the inbox with SMS threads).
            $booking = Booking::withoutEvents(function () use ($vehicle, $customer, $driver, $service, $rental, $from, $to, $pickup, $return, $quote, $confirmed, $total, $status, $created, $past) {
                do {
                    $code = 'AP'.strtoupper(Str::random(6));
                } while (Booking::where('code', $code)->exists());

                return Booking::create([
                    'code' => $code, 'vehicle_id' => $vehicle->id, 'customer_id' => $customer->id, 'driver_id' => $driver?->id,
                    'driver_response' => $driver ? 'accepted' : null, 'assigned_at' => $driver ? $created->copy()->addHours(2) : null,
                    'customer_name' => $customer->name, 'phone' => $customer->phone, 'service_type' => $service, 'rental_type' => $rental,
                    'pickup_address' => $from[0], 'pickup_lat' => $from[1], 'pickup_lng' => $from[2],
                    'dropoff_address' => $to[0], 'dropoff_lat' => $to[1], 'dropoff_lng' => $to[2],
                    'pickup_at' => $pickup, 'return_at' => $return, 'passengers' => mt_rand(1, $vehicle->seats),
                    'distance_km' => $quote['distance_km'], 'estimated_price' => $quote['total'], 'price_breakdown' => $quote['lines'],
                    'price_status' => $confirmed ? 'confirmed' : 'estimated', 'final_price' => $confirmed ? $total : null, 'price_adjustments' => [],
                    'confirmed_at' => $confirmed ? $created->copy()->addHours(1) : null,
                    'trip_status' => $status === Booking::STATUS_COMPLETED ? 'closed' : null,
                    'status' => $status, 'cancel_reason' => $status === Booking::STATUS_CANCELLED ? 'ลูกค้าเปลี่ยนแผนการเดินทาง' : null,
                    'paid_amount' => 0, 'source' => ['web', 'web', 'chat'][mt_rand(0, 2)],
                    'created_at' => $created, 'updated_at' => $created,
                ]);
            });

            $deposit = (int) (ceil($total * 0.3 / 10) * 10);
            $plan = match ($status) {
                Booking::STATUS_DEPOSIT_PAID => [$deposit],
                Booking::STATUS_PAID, Booking::STATUS_CONFIRMED, Booking::STATUS_COMPLETED => mt_rand(0, 2) ? [$total] : [$deposit, $total - $deposit],
                Booking::STATUS_CANCELLED => mt_rand(0, 2) === 0 ? [$deposit] : [],
                default => [],
            };
            $paidSum = 0;
            foreach ($plan as $i => $amount) {
                $paidAt = $i === 0 ? $created->copy()->addMinutes(mt_rand(5, 120)) : $pickup->copy()->subHours(mt_rand(0, 12));
                if ($paidAt->gt($now)) {
                    $paidAt = $now->copy()->subMinutes(mt_rand(5, 120));
                }
                if ($paidAt->lt($created)) {
                    $paidAt = $created->copy()->addMinutes(10);
                }
                $method = ['qr_promptpay', 'qr_promptpay', 'card', 'qr_promptpay'][mt_rand(0, 3)];
                if ($i === 1 && mt_rand(0, 3) === 0) {
                    $method = 'cash';
                }
                Payment::create([
                    'booking_id' => $booking->id, 'provider' => $method === 'cash' ? 'manual' : 'beam', 'method' => $method,
                    'plan' => count($plan) > 1 && $i === 0 || $status === Booking::STATUS_DEPOSIT_PAID ? 'deposit' : 'full',
                    'amount_satang' => $amount * 100, 'reference_id' => self::MARK.$booking->code.'-'.Str::upper(Str::random(4)),
                    'payment_link_id' => $method === 'cash' ? null : 'demo_'.Str::random(10), 'status' => Payment::STATUS_PAID,
                    'paid_at' => $paidAt, 'created_at' => $paidAt, 'updated_at' => $paidAt,
                ]);
                $paidSum += $amount;
            }
            Booking::withoutEvents(fn () => $booking->update(['paid_amount' => $paidSum]));
        };
    }
}
