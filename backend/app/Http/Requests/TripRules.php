<?php

namespace App\Http\Requests;

/** Validation rules shared by quote and booking requests. */
trait TripRules
{
    protected function tripRules(): array
    {
        return [
            'service_type' => ['required', 'in:airport,business,private'],
            'rental_type' => ['required', 'in:transfer,hourly,daily'],
            'pickup_at' => ['required', 'date', 'before:'.now()->addYears(2)->toDateTimeString()],
            'return_at' => ['nullable', 'required_unless:rental_type,transfer', 'date', 'after:pickup_at', $this->maxRentalDays(...)],
            'passengers' => ['required', 'integer', 'min:1', 'max:20'],
            'pickup_map_url' => ['nullable', 'string', 'max:2000'],
            'dropoff_map_url' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /** Longer rentals are agreed with staff; this also stops typing mistakes such as a wrong year. */
    private function maxRentalDays(string $attribute, mixed $value, \Closure $fail): void
    {
        $start = strtotime((string) $this->input('pickup_at'));
        $end = strtotime((string) $value);
        if ($this->input('rental_type') !== 'transfer' && $start && $end && $end - $start > 60 * 86400) {
            $fail(__('จองออนไลน์ได้ไม่เกิน 60 วันต่อครั้ง หากต้องการนานกว่านี้กรุณาติดต่อทีมงาน'));
        }
    }

    public function attributes(): array
    {
        return array_map(fn (string $name) => __($name), [
            'customer_name' => 'ชื่อ-นามสกุล',
            'phone' => 'เบอร์โทรศัพท์',
            'pickup_address' => 'จุดรับ',
            'dropoff_address' => 'จุดส่ง',
            'pickup_at' => 'วันเวลารับ',
            'return_at' => 'วันเวลาสิ้นสุด',
            'passengers' => 'จำนวนผู้โดยสาร',
            'vehicle' => 'รุ่นรถ',
        ]);
    }
}
