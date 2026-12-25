<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Customer;
use App\Models\Vehicle;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

/**
 * Creates a booking awaiting payment from validated trip data. Used by the website
 * booking form and by the AI chatbot, so both always price the trip with
 * PricingService — a caller can never set the price itself.
 */
class BookingCreator
{
    public function __construct(private PricingService $pricing, private MapLinkParser $maps) {}

    /**
     * @param  array  $data  validated fields of StoreBookingRequest
     * @param  array  $extra  extra columns, e.g. ['source' => 'chat', 'conversation_id' => 1]
     * @param  string  $channel  a key of Booking::CHANNEL_PREFIXES: decides how the booking number starts
     */
    public function create(array $data, array $extra = [], string $channel = 'web'): Booking
    {
        $vehicle = Vehicle::where('slug', $data['vehicle'])->where('is_active', true)->firstOrFail();

        if ($data['passengers'] > $vehicle->seats) {
            throw ValidationException::withMessages([
                'passengers' => __(':vehicle รองรับได้สูงสุด :n ท่าน', ['vehicle' => $vehicle->name, 'n' => $vehicle->seats]),
            ]);
        }

        // Never trust client coordinates: resolve the pasted links again here.
        $from = filled($data['pickup_map_url'] ?? null) ? $this->maps->parse($data['pickup_map_url']) : null;
        $to = filled($data['dropoff_map_url'] ?? null) ? $this->maps->parse($data['dropoff_map_url']) : null;

        // Thai time whatever offset was sent: it is stored without one, and the night surcharge depends on the hour.
        $pickupAt = Carbon::parse($data['pickup_at'])->timezone(config('app.timezone'));
        $returnAt = $data['rental_type'] === 'transfer' || empty($data['return_at']) ? null : Carbon::parse($data['return_at'])->timezone(config('app.timezone'));

        $quote = $this->pricing->estimate($vehicle, $data['rental_type'], $data['service_type'], $pickupAt, $returnAt, $from, $to);

        $customer = Customer::fromBooking($data['customer_name'], $data['phone']);

        return Booking::create([
            'code' => Booking::newCode($channel),
            'vehicle_id' => $vehicle->id,
            'customer_id' => $customer->id,
            'customer_name' => $data['customer_name'],
            'phone' => $data['phone'],
            'service_type' => $data['service_type'],
            'rental_type' => $data['rental_type'],
            'pickup_address' => $data['pickup_address'],
            'pickup_map_url' => $this->mapLink($data['pickup_map_url'] ?? null, $from),
            'pickup_lat' => $from['lat'] ?? null,
            'pickup_lng' => $from['lng'] ?? null,
            'dropoff_address' => $data['dropoff_address'],
            'dropoff_map_url' => $this->mapLink($data['dropoff_map_url'] ?? null, $to),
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
            ...$extra,
        ]);
    }

    /** Keeps only a real web link; typed coordinates become a Google Maps link. */
    private function mapLink(?string $pasted, ?array $pin): ?string
    {
        return Booking::webLink($pasted) ?? ($pin ? "https://www.google.com/maps/search/?api=1&query={$pin['lat']},{$pin['lng']}" : null);
    }
}
