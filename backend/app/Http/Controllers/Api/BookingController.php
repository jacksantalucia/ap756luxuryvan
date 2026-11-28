<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreBookingRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\Vehicle;
use App\Services\MapLinkParser;
use App\Services\PricingService;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

class BookingController extends Controller
{
    public function store(StoreBookingRequest $request, PricingService $pricing, MapLinkParser $maps)
    {
        $data = $request->validated();
        $vehicle = Vehicle::where('slug', $data['vehicle'])->where('is_active', true)->firstOrFail();

        if ($data['passengers'] > $vehicle->seats) {
            throw ValidationException::withMessages([
                'passengers' => "{$vehicle->name} รองรับได้สูงสุด {$vehicle->seats} ท่าน",
            ]);
        }

        // Never trust client coordinates: resolve the pasted links again here.
        $from = filled($data['pickup_map_url'] ?? null) ? $maps->parse($data['pickup_map_url']) : null;
        $to = filled($data['dropoff_map_url'] ?? null) ? $maps->parse($data['dropoff_map_url']) : null;

        $pickupAt = Carbon::parse($data['pickup_at']);
        $returnAt = $data['rental_type'] === 'transfer' || empty($data['return_at']) ? null : Carbon::parse($data['return_at']);

        $quote = $pricing->estimate($vehicle, $data['rental_type'], $data['service_type'], $pickupAt, $returnAt, $from, $to);

        $customer = Customer::fromBooking($data['customer_name'], $data['phone']);

        $booking = Booking::create([
            'vehicle_id' => $vehicle->id,
            'customer_id' => $customer->id,
            'customer_name' => $data['customer_name'],
            'phone' => $data['phone'],
            'service_type' => $data['service_type'],
            'rental_type' => $data['rental_type'],
            'pickup_address' => $data['pickup_address'],
            'pickup_map_url' => $data['pickup_map_url'] ?? null,
            'pickup_lat' => $from['lat'] ?? null,
            'pickup_lng' => $from['lng'] ?? null,
            'dropoff_address' => $data['dropoff_address'],
            'dropoff_map_url' => $data['dropoff_map_url'] ?? null,
            'dropoff_lat' => $to['lat'] ?? null,
            'dropoff_lng' => $to['lng'] ?? null,
            'pickup_at' => $pickupAt,
            'return_at' => $returnAt,
            'passengers' => $data['passengers'],
            'note' => $data['note'] ?? null,
            'distance_km' => $quote['distance_km'],
            'estimated_price' => $quote['total'],
            'price_breakdown' => $quote['lines'],
            'status' => Booking::STATUS_PENDING_PAYMENT,
        ]);

        return (new BookingResource($booking->load('vehicle', 'payments')))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Booking $booking)
    {
        return new BookingResource($booking->load('vehicle', 'payments'));
    }
}
