<?php

namespace App\Models;

use App\Models\Concerns\Translatable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Vehicle extends Model
{
    use Translatable;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'amenities' => 'array',
            'seat_layout' => 'array',
            'rating' => 'float',
            'is_active' => 'boolean',
        ];
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    public function getNameAttribute(): string
    {
        return "{$this->brand} {$this->model}";
    }
}
