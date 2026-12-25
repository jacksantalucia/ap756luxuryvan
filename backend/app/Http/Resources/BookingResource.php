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

        // Long after the trip the link still shows the payment history, but no longer where the customer went.
        $old = $this->pickup_at && $this->endsAt()->addDays(30)->isPast();
        $hidden = __('ซ่อนไว้เพื่อความเป็นส่วนตัว');

        return [
            'code' => $this->code,
            'key' => $this->access_key,
            'trip_status' => $this->trip_status,
            'driver' => $this->driverForCustomer(),
            'status' => $this->status,
            'customer_name' => $this->customer_name,
            'phone' => $masked,
            'service_type' => $this->service_type,
            'rental_type' => $this->rental_type,
            'pickup_address' => $old ? $hidden : $this->pickup_address,
            'pickup_map_url' => $old ? null : $this->pickup_map_url,
            'dropoff_address' => $old ? $hidden : $this->dropoff_address,
            'dropoff_map_url' => $old ? null : $this->dropoff_map_url,
            'pickup_at' => $this->pickup_at?->toIso8601String(),
            'return_at' => $this->return_at?->toIso8601String(),
            'passengers' => $this->passengers,
            'distance_km' => $this->distance_km,
            // Total due: the confirmed price once staff reviewed it (field name kept for the site).
            'estimated_price' => $this->total(),
            'price_confirmed' => $this->price_status === 'confirmed',
            // Thai in every language: the site recognises the lines and shows them in the customer's (frontend/lib/pricing.ts).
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
                'by_driver' => $p->driver_id !== null,
                'plan' => $p->plan,
                'amount' => $p->amountBaht(),
                'status' => $p->status,
                'paid_at' => $p->paid_at?->toIso8601String(),
            ])),
            // Unpaid bookings are released after this time.
            'pay_by' => $this->status === \App\Models\Booking::STATUS_PENDING_PAYMENT && ! $this->trip_status
                ? $this->created_at?->copy()->addHours(\App\Models\Booking::PAYMENT_WINDOW_HOURS)->toIso8601String() : null,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }

    /** Who is coming: once the driver accepted, until the trip is over. The phone number only from the day before. */
    private function driverForCustomer(): ?array
    {
        $b = $this->resource;
        if (! $b->driver_id || $b->driver_response !== 'accepted' || $b->trip_status === 'closed' || ! in_array($b->status, \App\Models\Booking::ACTIVE_STATUSES, true)) {
            return null;
        }
        $near = now()->gte($b->pickup_at->copy()->subDay()) && now()->lte($b->endsAt()->addDay());

        return [
            'name' => $b->driver->nickname ? "{$b->driver->name} ({$b->driver->nickname})" : $b->driver->name,
            'plate' => $b->driver->plate_no,
            'phone' => $near ? $b->driver->phone : null,
        ];
    }
}
