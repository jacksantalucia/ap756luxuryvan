<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Driver extends Model
{
    public const STATUSES = ['active', 'off', 'inactive'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['languages' => 'array', 'license_expiry' => 'date', 'rating' => 'float', 'is_available' => 'boolean'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function workDays(): HasMany
    {
        return $this->hasMany(WorkDay::class);
    }

    /** Can this driver answer job offers in the portal? */
    public function hasPortalAccess(): bool
    {
        return $this->user_id !== null && (bool) $this->user?->is_active;
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    public function toAdminArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'nickname' => $this->nickname,
            'phone' => $this->phone,
            'line_id' => $this->line_id,
            'license_no' => $this->license_no,
            'license_expiry' => $this->license_expiry?->toDateString(),
            'license_expiring' => $this->license_expiry !== null && $this->license_expiry->lt(now()->addDays(30)),
            'vehicle_id' => $this->vehicle_id,
            'vehicle' => $this->vehicle?->name,
            'plate_no' => $this->plate_no,
            'status' => $this->status,
            'languages' => $this->languages ?? [],
            'rating' => $this->rating,
            'notes' => $this->notes,
            'is_available' => (bool) $this->is_available,
            'has_account' => $this->user_id !== null,
            'account_active' => $this->relationLoaded('user') ? (bool) $this->user?->is_active : null,
            'account_must_change' => $this->relationLoaded('user') ? (bool) $this->user?->must_change_password : null,
            'last_login_at' => $this->relationLoaded('user') ? $this->user?->last_login_at?->toIso8601String() : null,
        ];
    }
}
