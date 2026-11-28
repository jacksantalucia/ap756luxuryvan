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
            'pickup_at' => ['required', 'date'],
            'return_at' => ['nullable', 'required_unless:rental_type,transfer', 'date', 'after:pickup_at'],
            'passengers' => ['required', 'integer', 'min:1', 'max:20'],
            'pickup_map_url' => ['nullable', 'string', 'max:2000'],
            'dropoff_map_url' => ['nullable', 'string', 'max:2000'],
        ];
    }

    public function attributes(): array
    {
        return [
            'customer_name' => 'ชื่อ-นามสกุล',
            'phone' => 'เบอร์โทรศัพท์',
            'pickup_address' => 'จุดรับ',
            'dropoff_address' => 'จุดส่ง',
            'pickup_at' => 'วันเวลารับ',
            'return_at' => 'วันเวลาสิ้นสุด',
            'passengers' => 'จำนวนผู้โดยสาร',
            'vehicle' => 'รุ่นรถ',
        ];
    }
}
