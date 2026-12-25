<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\QuoteRequest;
use App\Models\Vehicle;
use App\Services\PricingService;
use Illuminate\Support\Carbon;

class QuoteController extends Controller
{
    /**
     * Returns an estimate for every active vehicle that fits the party
     * (or only the requested `vehicle`).
     */
    public function store(QuoteRequest $request, PricingService $pricing)
    {
        $data = $request->validated();
        $pickupAt = Carbon::parse($data['pickup_at'])->timezone(config('app.timezone'));
        $returnAt = isset($data['return_at']) ? Carbon::parse($data['return_at'])->timezone(config('app.timezone')) : null;

        $vehicles = Vehicle::where('is_active', true)
            ->when($data['vehicle'] ?? null, fn ($q, $slug) => $q->where('slug', $slug))
            ->orderBy('sort')
            ->get();

        $quotes = $vehicles->map(function (Vehicle $v) use ($pricing, $data, $pickupAt, $returnAt) {
            $quote = $pricing->estimate(
                $v,
                $data['rental_type'],
                $data['service_type'],
                $pickupAt,
                $returnAt,
                $data['pickup'] ?? null,
                $data['dropoff'] ?? null,
            );

            return [...$quote, 'vehicle' => $v->slug, 'fits' => $v->seats >= $data['passengers']];
        })->values();

        return response()->json(['quotes' => $quotes]);
    }
}
