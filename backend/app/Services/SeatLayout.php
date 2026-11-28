<?php

namespace App\Services;

/**
 * Builds the seat_layout used by the 3D seat map (same seat names/features as
 * VehicleSeeder). Rows go front to back; types: driver | front | captain | bench | gap.
 */
class SeatLayout
{
    public const MIN = 1;

    public const MAX = 16;

    public static function generate(int $seats): array
    {
        $seats = max(self::MIN, min(self::MAX, $seats));
        $driver = ['t' => 'driver', 'name' => 'คนขับมืออาชีพ', 'f' => ['ใบขับขี่สาธารณะ', 'แต่งกายสุภาพ']];
        $front = ['t' => 'front', 'name' => 'เบาะหน้าข้างคนขับ', 'f' => ['เข็มขัดนิรภัย 3 จุด', 'ช่องชาร์จ USB']];
        $captain = ['t' => 'captain', 'name' => 'VIP Captain Seat', 'f' => ['เบาะหนังแท้', 'ปรับเอนได้', 'ที่วางแขน', 'ช่องชาร์จ USB']];
        $bench = ['t' => 'bench', 'name' => 'เบาะแถวหลัง', 'f' => ['เบาะหนัง', 'ปรับเอนได้', 'ช่องแอร์ส่วนตัว']];
        $gap = ['t' => 'gap'];

        $rows = [[$front, $driver]]; // Thailand: right-hand drive, driver on the right
        $left = $seats - 1;
        while ($left > 3) {
            $rows[] = [$captain, $gap, $captain];
            $left -= 2;
        }
        if ($left > 0) {
            $rows[] = array_fill(0, $left, $bench);
        }

        return $rows;
    }

    /** Passenger seats in a layout (everything except the driver and aisles). */
    public static function count(array $layout): int
    {
        $n = 0;
        foreach ($layout as $row) {
            foreach ((array) $row as $seat) {
                if (! in_array($seat['t'] ?? 'gap', ['driver', 'gap'], true)) {
                    $n++;
                }
            }
        }

        return $n;
    }
}
