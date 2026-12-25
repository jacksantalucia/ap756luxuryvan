<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\CmsItem;
use App\Models\Customer;
use App\Models\Driver;
use App\Models\Expense;
use App\Models\Payment;
use App\Models\Role;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\PricingService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * Sample drivers, customers (tagged "demo"), ~90 bookings over the last
 * 60 days and next 2 weeks, payments, expenses, CMS content and one staff
 * account per role, so every back-office screen has data to show.
 *
 *   php artisan db:seed --class=DemoDataSeeder
 */
class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        mt_srand(756);
        $tz = config('app.timezone');
        $vehicles = Vehicle::all()->keyBy('slug');
        $pricing = new PricingService;

        // Staff accounts for trying each role (same password as the seeded admin).
        if ($pw = env('ADMIN_SEED_PASSWORD')) {
            foreach (['sales' => 'ฝ่ายขาย ทดสอบ', 'dispatcher' => 'ฝ่ายจัดคิว ทดสอบ', 'accountant' => 'ฝ่ายบัญชี ทดสอบ', 'content_editor' => 'ผู้ดูแลเนื้อหา ทดสอบ', 'manager' => 'ผู้จัดการ ทดสอบ'] as $key => $name) {
                User::firstOrCreate(['email' => str_replace('_', '', $key).'@ap756.local'], [
                    'name' => $name, 'password' => $pw, 'role_id' => Role::where('key', $key)->value('id'), 'is_active' => true,
                ]);
            }
        }

        $driverData = [
            ['สมชาย ใจดี', 'ชาย', 'toyota-alphard-40', 'ฮว 7561', ['th', 'en'], 4.9],
            ['ประเสริฐ มีสุข', 'เสริฐ', 'mercedes-benz-sprinter', 'ฮฬ 7562', ['th', 'en', 'zh'], 5.0],
            ['วิชัย ศรีสุข', 'ชัย', 'toyota-alphard-30', 'ฮอ 7563', ['th'], 4.7],
            ['อนุชา บุญมา', 'นุ', 'mercedes-benz-sprinter', 'ฮม 7564', ['th', 'en'], 4.8],
            ['ธนพล แก้วใส', 'พล', 'toyota-alphard-30', 'ฮม 7565', ['th'], 4.6],
            ['กิตติ ทองดี', 'ตี๋', 'toyota-alphard-40', 'ฮว 7566', ['th', 'en', 'ja'], 4.9],
        ];
        $drivers = collect($driverData)->map(fn ($d, $i) => Driver::firstOrCreate(['plate_no' => $d[3]], [
            'name' => $d[0], 'nickname' => $d[1], 'phone' => '08'.mt_rand(10000000, 99999999),
            'license_no' => 'ท.'.mt_rand(10000000, 99999999), 'license_expiry' => now()->addDays($i === 4 ? 20 : mt_rand(200, 1500))->toDateString(),
            'vehicle_id' => $vehicles[$d[2]]->id ?? null, 'status' => $i === 4 ? 'off' : 'active', 'languages' => $d[4], 'rating' => $d[5],
        ]));

        $names = ['คุณวรรณา ศักดิ์ดี', 'Mr. John Carter', 'คุณพิมพ์ชนก อินทร์แก้ว', 'คุณธีรวัฒน์ รุ่งเรือง', 'Ms. Akiko Tanaka', 'คุณสุภาพร มณีรัตน์', 'คุณณัฐพล วงศ์ใหญ่', 'Mr. Li Wei', 'คุณอรอุมา แสงทอง',
            'คุณกฤษดา พรหมมา', 'บจก. สยามเทรด (คุณเอก)', 'คุณมาลี ชื่นใจ', 'Mr. David Kim', 'คุณปิยะ ทรัพย์มาก', 'คุณจันทร์เพ็ญ สุขสวัสดิ์', 'บมจ. ไทยโลจิสติกส์ (คุณนิด)', 'คุณศิริชัย เพชรงาม', 'Ms. Sarah Lee',
            'คุณภัทรา ใจงาม', 'คุณอภิสิทธิ์ ดวงดี', 'คุณรัชนี บุญเรือง', 'Mr. Hans Müller', 'คุณสมศักดิ์ เจริญผล', 'คุณกนกวรรณ ทองคำ'];
        $customers = collect($names)->map(function ($n, $i) {
            $corp = str_contains($n, 'บจก.') || str_contains($n, 'บมจ.');

            return Customer::firstOrCreate(['phone' => '09'.str_pad((string) (12345670 + $i * 7919), 8, '0', STR_PAD_LEFT)], [
                'name' => $n, 'tier' => $corp ? 'corporate' : ($i % 6 === 0 ? 'vip' : 'regular'), 'tags' => ['demo'],
                'company' => $corp ? trim(explode('(', $n)[0]) : null, 'email' => $corp ? 'booking'.$i.'@example.com' : null,
            ]);
        });

        $places = [
            ['ท่าอากาศยานสุวรรณภูมิ', 13.69, 100.7501], ['ท่าอากาศยานดอนเมือง', 13.9126, 100.6068], ['สยามพารากอน', 13.7468, 100.5350],
            ['โรงแรมแมนดาริน โอเรียนเต็ล', 13.7237, 100.5144], ['เซ็นทรัลพัทยา', 12.9346, 100.8832], ['หัวหิน มาร์เก็ตวิลเลจ', 12.5539, 99.9605],
            ['อาคารเอ็มไพร์ทาวเวอร์ สาทร', 13.7192, 100.5293], ['ไอคอนสยาม', 13.7266, 100.5103], ['เขาใหญ่ (โบนันซ่า)', 14.5354, 101.3796],
            ['อยุธยา วัดมหาธาตุ', 14.3571, 100.5676], ['ไบเทค บางนา', 13.6695, 100.6094], ['ศูนย์ประชุมสิริกิติ์', 13.7234, 100.5597],
        ];
        $hours = [5, 7, 8, 9, 10, 13, 14, 16, 18, 20, 23];
        $slugs = $vehicles->keys()->all();
        $today = now($tz)->startOfDay();
        $count = 0;

        for ($dayOffset = -60; $dayOffset <= 14; $dayOffset++) {
            $n = $dayOffset < 0 ? mt_rand(0, 2) : mt_rand(0, 3);
            for ($k = 0; $k < $n; $k++) {
                $count++;
                $vehicle = $vehicles[$slugs[mt_rand(0, count($slugs) - 1)]];
                $customer = $customers[mt_rand(0, $customers->count() - 1)];
                $service = ['airport', 'airport', 'business', 'private'][mt_rand(0, 3)];
                $rental = $service === 'airport' ? 'transfer' : ['transfer', 'hourly', 'daily'][mt_rand(0, 2)];
                $from = $places[$service === 'airport' ? mt_rand(0, 1) : mt_rand(2, count($places) - 1)];
                do {
                    $to = $places[mt_rand(0, count($places) - 1)];
                } while ($to === $from);
                $pickup = $today->copy()->addDays($dayOffset)->setTime($hours[mt_rand(0, count($hours) - 1)], [0, 15, 30, 45][mt_rand(0, 3)]);
                $return = match ($rental) {
                    'hourly' => $pickup->copy()->addHours(mt_rand(4, 9)),
                    'daily' => $pickup->copy()->addDays(mt_rand(1, 2))->setTime(18, 0),
                    default => null,
                };
                $quote = $pricing->estimate($vehicle, $rental, $service, $pickup, $return, ['lat' => $from[1], 'lng' => $from[2]], ['lat' => $to[1], 'lng' => $to[2]]);
                $created = $pickup->copy()->subDays(mt_rand(1, 10))->subHours(mt_rand(0, 12));
                if ($created->gt(now())) {
                    $created = now()->subHours(mt_rand(1, 30));
                }

                $past = $dayOffset < 0;
                $roll = mt_rand(1, 100);
                $status = $past
                    ? ($roll <= 82 ? Booking::STATUS_COMPLETED : ($roll <= 92 ? Booking::STATUS_CANCELLED : Booking::STATUS_EXPIRED))
                    : ($roll <= 25 ? Booking::STATUS_PENDING_PAYMENT : ($roll <= 60 ? Booking::STATUS_DEPOSIT_PAID : ($roll <= 80 ? Booking::STATUS_PAID : Booking::STATUS_CONFIRMED)));
                $confirmed = $past ? $status === Booking::STATUS_COMPLETED || mt_rand(0, 1) : ($status === Booking::STATUS_CONFIRMED || mt_rand(1, 100) <= 55);
                $adjust = $confirmed && mt_rand(1, 100) <= 30 ? [['label' => ['ค่ารอเพิ่ม 1 ชม.', 'แวะจุดรับเพิ่ม', 'ส่วนลดลูกค้าประจำ', 'ค่าทางด่วน'][$i = mt_rand(0, 3)], 'amount' => [500, 300, -300, 150][$i]]] : [];
                $final = $confirmed ? max(0, $quote['total'] + array_sum(array_column($adjust, 'amount'))) : null;
                $total = $final ?? $quote['total'];

                $booking = Booking::create([
                    'vehicle_id' => $vehicle->id, 'customer_id' => $customer->id,
                    'driver_id' => in_array($status, [Booking::STATUS_COMPLETED, Booking::STATUS_CONFIRMED, Booking::STATUS_PAID], true) || ($status === Booking::STATUS_DEPOSIT_PAID && mt_rand(0, 1))
                        ? $drivers->where('vehicle_id', $vehicle->id)->whereNotIn('status', ['off'])->values()->get(mt_rand(0, 1))?->id ?? $drivers[mt_rand(0, 3)]->id : null,
                    'customer_name' => $customer->name, 'phone' => $customer->phone,
                    'service_type' => $service, 'rental_type' => $rental,
                    'pickup_address' => $from[0], 'pickup_lat' => $from[1], 'pickup_lng' => $from[2],
                    'dropoff_address' => $to[0], 'dropoff_lat' => $to[1], 'dropoff_lng' => $to[2],
                    'pickup_at' => $pickup, 'return_at' => $return, 'passengers' => mt_rand(1, $vehicle->seats), 'note' => mt_rand(1, 5) === 1 ? 'ขอน้ำดื่มเย็น และป้ายชื่อรับที่สนามบิน' : null,
                    'distance_km' => $quote['distance_km'], 'estimated_price' => $quote['total'], 'price_breakdown' => $quote['lines'],
                    'price_status' => $confirmed ? 'confirmed' : 'estimated', 'final_price' => $final, 'price_adjustments' => $adjust,
                    'confirmed_at' => $confirmed ? $created->copy()->addHours(2) : null,
                    'status' => $status, 'cancel_reason' => $status === Booking::STATUS_CANCELLED ? 'ลูกค้าเปลี่ยนแผนการเดินทาง' : null,
                    'paid_amount' => 0,
                    'created_at' => $created, 'updated_at' => $created,
                ]);
                if ($booking->driver_id) {
                    $booking->update(['assigned_at' => $created->copy()->addHours(3)]);
                }

                // Payments
                $deposit = (int) (ceil($total * 0.3 / 10) * 10);
                $plan = match ($status) {
                    Booking::STATUS_DEPOSIT_PAID => [$deposit],
                    Booking::STATUS_PAID, Booking::STATUS_CONFIRMED => mt_rand(0, 1) ? [$total] : [$deposit, $total - $deposit],
                    Booking::STATUS_COMPLETED => mt_rand(0, 1) ? [$total] : [$deposit, $total - $deposit],
                    Booking::STATUS_CANCELLED => mt_rand(0, 2) === 0 ? [$deposit] : [],
                    default => [],
                };
                $paidSum = 0;
                foreach ($plan as $i => $amount) {
                    $paidAt = $i === 0 ? $created->copy()->addMinutes(mt_rand(5, 90)) : $pickup->copy()->subHours(mt_rand(0, 20));
                    if ($paidAt->gt(now())) {
                        $paidAt = now()->subMinutes(mt_rand(10, 300));
                    }
                    $method = $i === 1 && mt_rand(0, 2) === 0 ? 'cash' : ['qr_promptpay', 'qr_promptpay', 'card'][mt_rand(0, 2)];
                    Payment::create([
                        'booking_id' => $booking->id, 'provider' => $method === 'cash' ? 'manual' : 'beam', 'method' => $method,
                        'plan' => $i === 0 && count($plan) > 1 || $status === Booking::STATUS_DEPOSIT_PAID ? 'deposit' : 'full',
                        'amount_satang' => $amount * 100, 'reference_id' => $booking->code.'-D'.Str::upper(Str::random(5)),
                        'payment_link_id' => $method === 'cash' ? null : 'demo_'.Str::random(10), 'status' => Payment::STATUS_PAID, 'paid_at' => $paidAt,
                        'created_at' => $paidAt, 'updated_at' => $paidAt,
                    ]);
                    $paidSum += $amount;
                }
                $booking->update(['paid_amount' => $paidSum]);
            }
        }

        // Expenses over the last 60 days
        $vendors = ['fuel' => ['PTT Station', 'Shell', 'Bangchak'], 'toll' => ['การทางพิเศษฯ', 'ที่จอดสนามบิน'], 'maintenance' => ['Toyota Service', 'Benz Service Center', 'B-Quik']];
        for ($d = -60; $d <= 0; $d++) {
            $date = $today->copy()->addDays($d);
            if (mt_rand(0, 1)) {
                $amt = mt_rand(1200, 3500);
                Expense::create(['spent_on' => $date->toDateString(), 'category' => 'fuel', 'description' => 'เติมน้ำมันดีเซล', 'amount' => $amt, 'vat_amount' => (int) round($amt * 7 / 107),
                    'vendor' => $vendors['fuel'][mt_rand(0, 2)], 'receipt_no' => 'RF'.mt_rand(100000, 999999), 'driver_id' => $drivers[mt_rand(0, 5)]->id]);
            }
            if (mt_rand(0, 2) === 0) {
                Expense::create(['spent_on' => $date->toDateString(), 'category' => 'toll', 'description' => 'ค่าทางด่วน/ที่จอดรถ', 'amount' => mt_rand(60, 450), 'vendor' => $vendors['toll'][mt_rand(0, 1)]]);
            }
            if ($date->day === 1 || $d === -60) {
                foreach ($drivers as $drv) {
                    Expense::create(['spent_on' => $date->toDateString(), 'category' => 'salary', 'description' => "เงินเดือนคนขับ {$drv->nickname}", 'amount' => 18000, 'driver_id' => $drv->id]);
                }
                Expense::create(['spent_on' => $date->toDateString(), 'category' => 'office', 'description' => 'ค่าเช่าสำนักงาน', 'amount' => 15000, 'withholding_tax' => 750, 'vendor' => 'บจก. อาคารสยาม']);
                Expense::create(['spent_on' => $date->toDateString(), 'category' => 'marketing', 'description' => 'โฆษณา Facebook / Google', 'amount' => 8560, 'vat_amount' => 560, 'vendor' => 'Meta / Google']);
            }
            if (mt_rand(1, 12) === 1) {
                $amt = mt_rand(2500, 18000);
                Expense::create(['spent_on' => $date->toDateString(), 'category' => 'maintenance', 'description' => ['เปลี่ยนถ่ายน้ำมันเครื่อง', 'เปลี่ยนยาง 4 เส้น', 'ล้างแอร์ เช็กระยะ', 'ซ่อมเบรก'][mt_rand(0, 3)],
                    'amount' => $amt, 'vat_amount' => (int) round($amt * 7 / 107), 'withholding_tax' => (int) round($amt / 1.07 * 0.03), 'vendor' => $vendors['maintenance'][mt_rand(0, 2)],
                    'vehicle_id' => $vehicles->values()[mt_rand(0, $vehicles->count() - 1)]->id, 'receipt_no' => 'INV'.mt_rand(10000, 99999)]);
            }
        }

        // CMS
        if (CmsItem::count() === 0) {
            CmsItem::create(['type' => 'announcement', 'title' => 'รับจองล่วงหน้าช่วงปีใหม่แล้ววันนี้', 'body' => 'จองก่อน 20 ธ.ค. รับส่วนลด 5% สำหรับทริปต่างจังหวัด', 'link_url' => '/booking', 'sort' => 1]);
            CmsItem::create(['type' => 'promotion', 'title' => 'รับส่งสุวรรณภูมิ เริ่ม ฿3,100', 'body' => 'Toyota ALPHARD 30 พร้อมคนขับ ค่าทางด่วนตามจริง', 'link_url' => '/booking?service=airport', 'sort' => 1]);
            $faqs = [
                ['ราคารวมค่าน้ำมันและค่าทางด่วนหรือไม่?', 'ราคารวมคนขับและน้ำมันแล้ว ค่าทางด่วนและที่จอดรถตามจริง ยกเว้นแพ็กเกจที่ระบุว่ารวม'],
                ['ต้องจองล่วงหน้ากี่วัน?', 'แนะนำอย่างน้อย 1 วัน ช่วงเทศกาลควรจองล่วงหน้า 3-7 วัน'],
                ['ชำระเงินได้ช่องทางใดบ้าง?', 'ThaiQR (พร้อมเพย์) และบัตรเครดิต/เดบิต ชำระมัดจำ 30% หรือเต็มจำนวนก็ได้'],
                ['ยกเลิกการจองได้หรือไม่?', 'ยกเลิกก่อนเดินทาง 48 ชั่วโมง คืนเงินมัดจำเต็มจำนวน'],
                ['คนขับพูดภาษาอังกฤษได้ไหม?', 'มีคนขับที่สื่อสารภาษาอังกฤษ จีน และญี่ปุ่นได้ แจ้งในหมายเหตุตอนจอง'],
            ];
            foreach ($faqs as $i => [$q, $a]) {
                CmsItem::create(['type' => 'faq', 'title' => $q, 'body' => $a, 'sort' => $i]);
            }
        }

        $this->command?->info("Demo data: {$drivers->count()} drivers, {$customers->count()} customers, {$count} bookings.");
    }
}
