<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Customer extends Model
{
    public const TIERS = ['regular', 'vip', 'corporate'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['tags' => 'array'];
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    /** Finds the customer by phone (digits only) or creates one; keeps the latest name. */
    public static function fromBooking(string $name, string $phone): self
    {
        $customer = static::firstOrCreate(['phone' => $phone], ['name' => $name, 'tags' => []]);
        if ($customer->name !== $name && $name !== '') {
            $customer->update(['name' => $name]);
        }

        return $customer;
    }
}
