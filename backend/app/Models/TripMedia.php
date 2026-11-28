<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Evidence photos and the customer signature for a trip (private storage). */
class TripMedia extends Model
{
    public const UPDATED_AT = null;

    public const KINDS = ['cabin', 'luggage', 'dropoff', 'signature', 'other'];

    public const KIND_LABELS = ['cabin' => 'ห้องโดยสาร', 'luggage' => 'กระเป๋า', 'dropoff' => 'จุดส่ง', 'signature' => 'ลายเซ็นลูกค้า', 'other' => 'อื่น ๆ'];

    protected $table = 'trip_media';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime', 'taken_at' => 'datetime', 'lat' => 'float', 'lng' => 'float'];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function toArrayFor(string $urlBase): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'label' => self::KIND_LABELS[$this->kind] ?? $this->kind,
            'url' => "{$urlBase}/{$this->id}",
            'lat' => $this->lat,
            'lng' => $this->lng,
            'taken_at' => ($this->taken_at ?? $this->created_at)?->toIso8601String(),
        ];
    }
}
