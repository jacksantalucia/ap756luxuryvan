<?php

namespace Database\Seeders;

use App\Models\Vehicle;
use Illuminate\Database\Seeder;

/**
 * Fleet master data. Prices are starting values; adjust them in the
 * `vehicles` table (or here, then re-seed) to match the real rate card.
 *
 * seat_layout: rows from front to back, seats left to right as seen from above.
 * Thailand is right-hand drive, so the driver is the last seat of the first row.
 * Each seat: { t: type, name, f: features[] }
 *   t = driver | front | captain | bench | gap
 * Every non-driver, non-gap seat counts toward `seats`.
 */
class VehicleSeeder extends Seeder
{
    public function run(): void
    {
        // Starting fleet for an empty system only. Docker seeds on every start: prices edited and
        // vehicles deleted in the back office must stay that way.
        if (Vehicle::exists()) {
            return;
        }

        $front = ['t' => 'front', 'name' => 'เบาะหน้าข้างคนขับ', 'f' => ['เข็มขัดนิรภัย 3 จุด', 'ช่องชาร์จ USB']];
        $driver = ['t' => 'driver', 'name' => 'คนขับมืออาชีพ', 'f' => ['ใบขับขี่สาธารณะ', 'แต่งกายสุภาพ']];
        $gap = ['t' => 'gap'];

        $vipCaptain = ['t' => 'captain', 'name' => 'VIP Captain Seat', 'f' => ['เบาะหนังแท้', 'ปรับเอนได้', 'ที่วางแขน', 'ช่องชาร์จ USB']];
        $lounge40 = ['t' => 'captain', 'name' => 'Executive Lounge Seat', 'f' => ['ปรับเอนไฟฟ้า + ที่พักขา', 'ระบบนวด', 'เบาะทำความร้อน/เย็น', 'โต๊ะพับในตัว', 'จอควบคุมส่วนตัว']];
        $lounge30 = ['t' => 'captain', 'name' => 'Pilot Seat', 'f' => ['ปรับเอนไฟฟ้า', 'ที่พักขาไฟฟ้า', 'เบาะหนัง', 'ที่วางแขนพับได้']];
        $bench = ['t' => 'bench', 'name' => 'เบาะแถวหลัง', 'f' => ['เบาะหนัง', 'ปรับเอนได้', 'ช่องแอร์ส่วนตัว']];

        $fleet = [
            [
                'slug' => 'mercedes-benz-sprinter',
                'brand' => 'Mercedes-Benz',
                'model' => 'Sprinter VIP',
                'tagline' => 'First Class on the road สำหรับกรุ๊ปผู้บริหาร',
                'description' => 'ห้องโดยสารสูงโปร่ง ยืนได้สบาย เบาะ Captain Seat หนังแท้ ไฟ Ambient Light ทีวีและระบบเสียงคุณภาพ เหมาะกับคณะผู้บริหาร งานสัมมนา และทริปครอบครัวใหญ่',
                'seats' => 10, 'luggage' => 8, 'color' => '#1b1b22', 'body_style' => 'van', 'badge' => 'Flagship',
                'base_fare' => 3500, 'included_km' => 20, 'price_per_km' => 25,
                'hourly_rate' => 1300, 'min_hours' => 4, 'daily_rate' => 9500,
                'amenities' => ['Wi-Fi', 'ทีวี + ระบบเสียง', 'Ambient Light', 'ตู้เย็นมินิบาร์', 'น้ำดื่ม', 'ผ้าเย็น', 'ช่องชาร์จทุกที่นั่ง', 'ห้องโดยสารสูงยืนได้'],
                'seat_layout' => [[$front, $driver], [$vipCaptain, $gap, $vipCaptain], [$vipCaptain, $gap, $vipCaptain], [$vipCaptain, $gap, $vipCaptain], [$bench, $bench, $bench]],
                'rating' => 5.0, 'sort' => 1,
            ],
            [
                'slug' => 'toyota-alphard-40',
                'brand' => 'Toyota',
                'model' => 'ALPHARD 40',
                'tagline' => 'Executive Lounge รุ่นล่าสุด หรูระดับเฟิร์สคลาส',
                'description' => 'Alphard โฉมใหม่ล่าสุด เบาะ Executive Lounge ปรับไฟฟ้าพร้อมระบบนวด ห้องโดยสารเงียบพิเศษ หลังคาซันรูฟคู่ เหมาะกับ VIP รับส่งสนามบินและงานธุรกิจระดับสูง',
                'seats' => 6, 'luggage' => 4, 'color' => '#f2f2f5', 'body_style' => 'mpv', 'badge' => 'ใหม่ล่าสุด',
                'base_fare' => 3900, 'included_km' => 20, 'price_per_km' => 28,
                'hourly_rate' => 1500, 'min_hours' => 4, 'daily_rate' => 10900,
                'amenities' => ['Wi-Fi', 'เบาะนวด', 'ซันรูฟคู่', 'ม่านไฟฟ้า', 'จอควบคุมส่วนตัว', 'น้ำดื่ม', 'ผ้าเย็น', 'ช่องชาร์จ'],
                'seat_layout' => [[$front, $driver], [$lounge40, $gap, $lounge40], [$bench, $bench, $bench]],
                'rating' => 5.0, 'sort' => 2,
            ],
            [
                'slug' => 'toyota-alphard-30',
                'brand' => 'Toyota',
                'model' => 'ALPHARD 30',
                'tagline' => 'หรูหรา นุ่มนวล คุ้มค่าที่สุดในระดับ VIP',
                'description' => 'เบาะ Pilot Seat ปรับไฟฟ้าพร้อมที่พักขา ห้องโดยสารกว้าง ช่วงล่างนุ่มนวล เหมาะกับรับส่งสนามบิน ทริปครอบครัว และลูกค้าองค์กร',
                'seats' => 6, 'luggage' => 4, 'color' => '#0f0f13', 'body_style' => 'mpv', 'badge' => 'ยอดนิยม',
                'base_fare' => 2900, 'included_km' => 20, 'price_per_km' => 22,
                'hourly_rate' => 1100, 'min_hours' => 4, 'daily_rate' => 7900,
                'amenities' => ['Wi-Fi', 'ประตูสไลด์ไฟฟ้า', 'ม่านบังแดด', 'น้ำดื่ม', 'ผ้าเย็น', 'ช่องชาร์จ'],
                'seat_layout' => [[$front, $driver], [$lounge30, $gap, $lounge30], [$bench, $bench, $bench]],
                'rating' => 4.9, 'sort' => 3,
            ],
            [
                'slug' => 'toyota-majesty',
                'brand' => 'Toyota',
                'model' => 'Majesty',
                'tagline' => 'VIP Van กว้างขวาง เหมาะกับกรุ๊ปและครอบครัว',
                'description' => 'รถตู้ VIP พรีเมียม ภายในกว้าง เบาะ Captain Seat แถวกลาง ระบบแอร์ทั่วคัน ขับขี่นุ่มนวล ราคาเป็นมิตร เหมาะกับทริปต่างจังหวัดและงานสัมมนา',
                'seats' => 9, 'luggage' => 6, 'color' => '#d91f33', 'body_style' => 'van', 'badge' => 'คุ้มค่า',
                'base_fare' => 2200, 'included_km' => 20, 'price_per_km' => 18,
                'hourly_rate' => 850, 'min_hours' => 4, 'daily_rate' => 5900,
                'amenities' => ['Wi-Fi', 'แอร์ทั่วคัน', 'ทีวี', 'น้ำดื่ม', 'ผ้าเย็น', 'ช่องชาร์จ'],
                'seat_layout' => [[$front, $driver], [$vipCaptain, $gap, $vipCaptain], [$bench, $bench, $bench], [$bench, $bench, $bench]],
                'rating' => 4.9, 'sort' => 4,
            ],
        ];

        foreach ($fleet as $v) {
            Vehicle::create($v);
        }
    }
}
