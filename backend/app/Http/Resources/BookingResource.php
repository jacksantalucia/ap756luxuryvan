<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Booking */
class BookingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // Mask the phone number: bookings are looked up by code only.
        $phone = $this->phone;
        $masked = strlen($phone) > 6 ? substr($phone, 0, 3).str_repeat('•', strlen($phone) - 6).substr($phone, -3) : $phone;

        return [
            'code' => $this->code,
            'status' => $this->status,
            'customer_name' => $this->customer_name,
            'phone' => $masked,
            'service_type' => $this->service_type,
            'rental_type' => $this->rental_type,
            'pickup_address' => $this->pickup_address,
            'pickup_map_url' => $this->pickup_map_url,
            'dropoff_address' => $this->dropoff_address,
            'dropoff_map_url' => $this->dropoff_map_url,
            'pickup_at' => $this->pickup_at?->toIso8601String(),
            'return_at' => $this->return_at?->toIso8601String(),
            'passengers' => $this->passengers,
            'distance_km' => $this->distance_km,
            // Total due: the confirmed price once staff reviewed it (field name kept for the site).
            'estimated_price' => $this->total(),
            'price_confirmed' => $this->price_status === 'confirmed',
            'price_breakdown' => [
                ...($this->price_breakdown ?? []),
                // The back-office wording for a typed net price is internal; customers see a neutral label.
                ...collect($this->price_adjustments ?? [])->map(fn ($a) => ['label' => $a['label'] === \App\Models\Booking::PRICE_OVERRIDE_LABEL ? 'ปรับราคาตามที่ทีมงานยืนยัน' : $a['label'], 'amount' => $a['amount']])->all(),
            ],
            'paid_amount' => $this->paid_amount,
            'outstanding' => $this->outstandingAmount(),
            'deposit' => $this->depositAmount(),
            'vehicle' => new VehicleResource($this->whenLoaded('vehicle')),
            'payments' => $this->whenLoaded('payments', fn () => $this->payments->map(fn ($p) => [
                'id' => $p->id,
                'method' => $p->method,
                'plan' => $p->plan,
                'amount' => $p->amountBaht(),
                'status' => $p->status,
                'paid_at' => $p->paid_at?->toIso8601String(),
            ])),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
