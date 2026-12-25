<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Vehicle */
class VehicleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'slug' => $this->slug,
            'brand' => $this->brand,
            'model' => $this->model,
            'name' => $this->name,
            'tagline' => $this->tagline,
            'description' => $this->description,
            'seats' => $this->seats,
            'luggage' => $this->luggage,
            'color' => $this->color,
            'body_style' => $this->body_style ?? 'mpv',
            'badge' => $this->badge,
            'rating' => $this->rating,
            'pricing' => [
                'base_fare' => $this->base_fare,
                'included_km' => $this->included_km,
                'price_per_km' => $this->price_per_km,
                'hourly_rate' => $this->hourly_rate,
                'min_hours' => $this->min_hours,
                'daily_rate' => $this->daily_rate,
            ],
            'amenities' => $this->amenities,
            'seat_layout' => $this->seat_layout,
            'translations' => $this->resource->translations(),
        ];
    }
}
