<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class QuoteRequest extends FormRequest
{
    use TripRules;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            ...$this->tripRules(),
            'vehicle' => ['nullable', 'string', 'exists:vehicles,slug'],
            // Coordinates already resolved by /maps/resolve (quotes are estimates only;
            // bookings re-resolve the links server side).
            'pickup' => ['nullable', 'array'],
            'pickup.lat' => ['required_with:pickup', 'numeric', 'between:-90,90'],
            'pickup.lng' => ['required_with:pickup', 'numeric', 'between:-180,180'],
            'dropoff' => ['nullable', 'array'],
            'dropoff.lat' => ['required_with:dropoff', 'numeric', 'between:-90,90'],
            'dropoff.lng' => ['required_with:dropoff', 'numeric', 'between:-180,180'],
        ];
    }
}
