<?php

namespace App\Services;

use App\Models\Vehicle;
use Carbon\CarbonInterface;

/**
 * Automatic price estimate.
 *
 *  transfer : base_fare (covers included_km) + extra km × price_per_km
 *  hourly   : max(hours, min_hours) × hourly_rate
 *  daily    : days × daily_rate (10 hrs/day)
 *  + airport fee (airport service), + 15% night surcharge (pickup 22:00-05:59)
 *  Total rounded up to the next 10 baht.
 *
 * Keep this in sync with frontend/lib/pricing.ts (used only as an offline fallback).
 */
class PricingService
{
    public const ROAD_FACTOR = 1.3;        // straight-line → road distance
    public const AIRPORT_FEE = 200;
    public const NIGHT_SURCHARGE = 0.15;

    public function estimate(
        Vehicle $vehicle,
        string $rentalType,
        string $serviceType,
        CarbonInterface $pickupAt,
        ?CarbonInterface $returnAt,
        ?array $from,
        ?array $to,
    ): array {
        $lines = [];
        $notes = [];
        $distance = ($from && $to) ? $this->roadDistanceKm($from, $to) : null;

        switch ($rentalType) {
            case 'hourly':
                $hours = $this->hoursBetween($pickupAt, $returnAt);
                $billed = max($hours, $vehicle->min_hours);
                $lines[] = ['label' => "เหมาชั่วโมง {$billed} ชม. × ฿".number_format($vehicle->hourly_rate), 'amount' => $billed * $vehicle->hourly_rate];
                if ($hours < $vehicle->min_hours) {
                    $notes[] = "ขั้นต่ำ {$vehicle->min_hours} ชั่วโมง";
                }
                break;

            case 'daily':
                $days = max(1, (int) ceil($this->hoursBetween($pickupAt, $returnAt) / 24));
                $lines[] = ['label' => "เหมารายวัน {$days} วัน × ฿".number_format($vehicle->daily_rate), 'amount' => $days * $vehicle->daily_rate];
                $notes[] = 'รวมคนขับ น้ำมัน วันละไม่เกิน 10 ชม.';
                break;

            default: // transfer
                $lines[] = ['label' => "ค่าบริการเริ่มต้น (รวม {$vehicle->included_km} กม.)", 'amount' => $vehicle->base_fare];
                if ($distance === null) {
                    $notes[] = 'ปักหมุดจุดรับ-ส่งด้วยลิงก์ Google Maps เพื่อคำนวณระยะทางจริง';
                } elseif ($distance > $vehicle->included_km) {
                    $extra = (int) ceil($distance - $vehicle->included_km);
                    $lines[] = ['label' => "ระยะทางเพิ่ม {$extra} กม. × ฿{$vehicle->price_per_km}", 'amount' => $extra * $vehicle->price_per_km];
                }
        }

        if ($serviceType === 'airport') {
            $lines[] = ['label' => 'ค่าธรรมเนียมสนามบิน/ที่จอดรถ', 'amount' => self::AIRPORT_FEE];
        }

        $subtotal = array_sum(array_column($lines, 'amount'));

        $hour = (int) $pickupAt->format('G');
        if ($hour >= 22 || $hour < 6) {
            $night = (int) round($subtotal * self::NIGHT_SURCHARGE);
            $lines[] = ['label' => 'ค่าบริการกลางคืน (22:00-06:00) 15%', 'amount' => $night];
            $subtotal += $night;
        }

        $total = (int) (ceil($subtotal / 10) * 10);
        $depositPercent = (int) config('services.booking.deposit_percent', 30);

        return [
            'vehicle_id' => $vehicle->id,
            'distance_km' => $distance,
            'lines' => $lines,
            'notes' => $notes,
            'total' => $total,
            'deposit' => (int) (ceil($total * $depositPercent / 100 / 10) * 10),
            'deposit_percent' => $depositPercent,
            'currency' => 'THB',
        ];
    }

    public function roadDistanceKm(array $from, array $to): float
    {
        $r = 6371.0;
        $dLat = deg2rad($to['lat'] - $from['lat']);
        $dLng = deg2rad($to['lng'] - $from['lng']);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($from['lat'])) * cos(deg2rad($to['lat'])) * sin($dLng / 2) ** 2;
        $km = 2 * $r * asin(min(1, sqrt($a)));

        return round($km * self::ROAD_FACTOR, 1);
    }

    private function hoursBetween(CarbonInterface $start, ?CarbonInterface $end): int
    {
        if (! $end || $end->lessThanOrEqualTo($start)) {
            return 0;
        }

        return (int) ceil($start->diffInMinutes($end) / 60);
    }
}
