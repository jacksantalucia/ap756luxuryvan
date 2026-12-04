<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Evidence photos for a trip (private storage). */
class TripMedia extends Model
{
    public const UPDATED_AT = null;

    /**
     * Photos the driver takes before confirming each trip step: kind => required.
     * One photo per kind (a new upload replaces the old one).
     */
    public const STEP_PHOTOS = [
        'arrived' => ['fuel' => true, 'arrival' => true],
        'picked_up' => ['pickup' => true, 'luggage' => true],
        'dropped_off' => ['dropoff' => true, 'stopover' => false, 'destination' => true],
        'closed' => ['closing' => true],
    ];

    /** Kinds the Driver Portal can upload. */
    public const KINDS = ['fuel', 'arrival', 'pickup', 'luggage', 'dropoff', 'stopover', 'destination', 'closing'];

    /** Labels, including kinds kept only for older trips (cabin, signature, other). */
    public const KIND_LABELS = [
        'fuel' => 'เกจน้ำมัน', 'arrival' => 'จุดรับ (ถึงจุดรับ)', 'pickup' => 'จุดรับ (รับผู้โดยสาร)', 'luggage' => 'กระเป๋า',
        'dropoff' => 'จุดดรอป', 'stopover' => 'จุดแวะส่ง', 'destination' => 'จุดส่ง', 'closing' => 'รูปปิดงาน',
        'cabin' => 'ห้องโดยสาร', 'signature' => 'ลายเซ็นลูกค้า', 'other' => 'อื่น ๆ',
    ];

    /** The trip step a photo kind belongs to, or null. */
    public static function stepOf(string $kind): ?string
    {
        foreach (self::STEP_PHOTOS as $step => $kinds) {
            if (array_key_exists($kind, $kinds)) {
                return $step;
            }
        }

        return null;
    }

    /** Labels of the required photos still missing before `$step` can be confirmed. */
    public static function missingFor(Booking $b, string $step): array
    {
        $have = $b->media()->pluck('kind')->all();
        $missing = [];
        foreach (self::STEP_PHOTOS[$step] ?? [] as $kind => $required) {
            if ($required && ! in_array($kind, $have, true)) {
                $missing[] = self::KIND_LABELS[$kind];
            }
        }

        return $missing;
    }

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
