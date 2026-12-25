<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Booking extends Model
{
    public const STATUS_PENDING_PAYMENT = 'pending_payment';
    public const STATUS_DEPOSIT_PAID = 'deposit_paid';
    public const STATUS_PAID = 'paid';
    public const STATUS_CONFIRMED = 'confirmed';
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_CANCELLED = 'cancelled';
    public const STATUS_EXPIRED = 'expired';

    /** Adjustment line created when staff type the net price directly. */
    public const PRICE_OVERRIDE_LABEL = 'ปรับราคาสุทธิโดยแอดมิน';

    /** Unpaid bookings are released after this many hours (routes/console.php). */
    public const PAYMENT_WINDOW_HOURS = 2;

    /**
     * Where a booking came from => how its number starts: AP and the channel's two letters. The number is the only
     * record of the channel and never changes, because the customer already has it.
     */
    public const CHANNEL_PREFIXES = [
        'web' => 'APWB', 'line' => 'APLN', 'facebook' => 'APFB', 'whatsapp' => 'APWA', 'wechat' => 'APWC',
        'agent' => 'APAG', 'sms' => 'APSM', 'phone' => 'APPH',
    ];

    public const CHANNEL_LABELS = [
        'web' => 'เว็บไซต์', 'line' => 'LINE', 'facebook' => 'Facebook', 'whatsapp' => 'WhatsApp', 'wechat' => 'WeChat',
        'agent' => 'Agent', 'sms' => 'SMS', 'phone' => 'โทรศัพท์',
    ];

    protected $guarded = ['id'];

    /** Opens the booking without any other check: only given out through customerUrl() and the customer API. */
    protected $hidden = ['access_key'];

    protected function casts(): array
    {
        return [
            'pickup_at' => 'datetime',
            'return_at' => 'datetime',
            'price_breakdown' => 'array',
            'pickup_lat' => 'float',
            'pickup_lng' => 'float',
            'dropoff_lat' => 'float',
            'dropoff_lng' => 'float',
            'distance_km' => 'float',
            'price_adjustments' => 'array',
            'confirmed_at' => 'datetime',
            'assigned_at' => 'datetime',
            'offer_expires_at' => 'datetime',
            'declined_driver_ids' => 'array',
        ];
    }

    /** The web link inside a pasted text. Customers type this field and staff and drivers open it, so nothing else may pass. */
    public static function webLink(?string $text): ?string
    {
        return preg_match('~https?://[^\s<>"\']+~i', (string) $text, $m) ? $m[0] : null;
    }

    protected function pickupMapUrl(): Attribute
    {
        return Attribute::make(get: fn (?string $v) => self::webLink($v));
    }

    protected function dropoffMapUrl(): Attribute
    {
        return Attribute::make(get: fn (?string $v) => self::webLink($v));
    }

    protected static function booted(): void
    {
        static::creating(function (Booking $booking) {
            $booking->code ??= self::newCode();
            $booking->access_key ??= Str::random(32);
        });

        // Omnichannel customer notifications. A failed notification must never block the booking itself.
        $notify = function (Booking $booking, bool $created) {
            try {
                // Own (nested) transaction = savepoint, so a DB error here does not abort the caller's transaction.
                \Illuminate\Support\Facades\DB::transaction(fn () => app(\App\Services\Omnichannel::class)->onBookingSaved($booking, $created));
            } catch (\Throwable $e) {
                report($e);
            }
        };
        static::created(fn (Booking $b) => $notify($b, true));
        static::updated(fn (Booking $b) => $notify($b, false));

        // Agent Program: keep the referral commission in step with payments and the booking status.
        static::updated(function (Booking $b) {
            if (! $b->wasChanged(['status', 'paid_amount', 'agent_id']) || ! ($b->agent_id || $b->getOriginal('agent_id'))) {
                return;
            }
            try {
                \Illuminate\Support\Facades\DB::transaction(fn () => app(\App\Services\AgentCommissions::class)->sync($b));
            } catch (\Throwable $e) {
                report($e); // never fail a payment or status change because of a commission
            }
        });
    }

    /** A free booking number for a channel, e.g. APLN8S55LE. An unknown channel counts as the website. */
    public static function newCode(?string $channel = 'web'): string
    {
        $prefix = self::CHANNEL_PREFIXES[$channel] ?? self::CHANNEL_PREFIXES['web'];
        do {
            $code = $prefix.strtoupper(Str::random(6));
        } while (static::where('code', $code)->exists());

        return $code;
    }

    /**
     * The channel the number tells. Two older shapes of eight characters are still in use: LN8S55LE (the channel
     * without AP, Dec 2026) and before that AP8S55LE, which tells no channel, whatever letters follow the AP.
     */
    public function channel(): ?string
    {
        $code = (string) $this->code;
        $prefix = strlen($code) > 8 ? substr($code, 0, 4) : 'AP'.substr($code, 0, 2);

        return array_search($prefix, self::CHANNEL_PREFIXES, true) ?: null;
    }

    /** The booking a customer opens with the key of their link. An unknown number and a wrong key get the same answer. */
    public static function openedBy(string $code, ?string $key): self
    {
        $b = static::where('code', $code)->first();
        abort_unless($b && $b->access_key && hash_equals($b->access_key, (string) $key), 403, __('กรุณายืนยันด้วยรหัสการจองและเบอร์โทร'));

        return $b;
    }

    /** The customer's own link, e.g. /booking/WBXXXXXX?k=… ($page: booking | payment). */
    public function customerPath(string $page = 'booking'): string
    {
        return "/{$page}/{$this->code}?k={$this->access_key}";
    }

    public function agent(): BelongsTo
    {
        return $this->belongsTo(Agent::class);
    }

    public function agentCommission(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(AgentCommission::class);
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(Driver::class);
    }

    public function tripEvents(): HasMany
    {
        return $this->hasMany(TripEvent::class)->orderBy('id');
    }

    public function media(): HasMany
    {
        return $this->hasMany(TripMedia::class)->orderBy('id');
    }

    public function confirmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'confirmed_by');
    }

    /** Price the customer owes: the admin-confirmed price once reviewed, else the estimate. */
    public function total(): int
    {
        return (int) ($this->final_price ?? $this->estimated_price);
    }

    public function outstandingAmount(): int
    {
        return max(0, $this->total() - $this->paid_amount);
    }

    public function depositAmount(): int
    {
        return (int) (ceil($this->total() * config('services.booking.deposit_percent', 30) / 100 / 10) * 10);
    }

    /** When the trip ends (for dispatch conflict checks): return time, or pickup + estimated duration. */
    public function endsAt(): \Illuminate\Support\Carbon
    {
        if ($this->return_at) {
            return $this->return_at->copy();
        }
        $minutes = $this->distance_km ? (int) max(60, $this->distance_km * 1.6 + 30) : 120;

        return $this->pickup_at->copy()->addMinutes($minutes);
    }

    public const STATUS_LABELS = [
        self::STATUS_PENDING_PAYMENT => 'รอชำระเงิน',
        self::STATUS_DEPOSIT_PAID => 'ชำระมัดจำแล้ว',
        self::STATUS_PAID => 'ชำระครบแล้ว',
        self::STATUS_CONFIRMED => 'ยืนยันงานแล้ว',
        self::STATUS_COMPLETED => 'เสร็จสิ้น',
        self::STATUS_CANCELLED => 'ยกเลิก',
        self::STATUS_EXPIRED => 'หมดเวลาชำระ',
    ];

    /** Statuses where the trip will (or did) happen. */
    public const ACTIVE_STATUSES = [self::STATUS_PENDING_PAYMENT, self::STATUS_DEPOSIT_PAID, self::STATUS_PAID, self::STATUS_CONFIRMED];

    /** A relation only if it was eager-loaded (lazy loading is disabled). */
    private function rel(string $name): mixed
    {
        return $this->relationLoaded($name) ? $this->getRelation($name) : null;
    }

    public function toAdminArray(bool $full = false): array
    {
        $data = [
            'id' => $this->id,
            'code' => $this->code,
            'status' => $this->status,
            'status_label' => self::STATUS_LABELS[$this->status] ?? $this->status,
            'price_status' => $this->price_status,
            'customer_id' => $this->customer_id,
            'customer_name' => $this->customer_name,
            'phone' => $this->phone,
            'customer_tier' => $this->rel('customer')?->tier,
            'service_type' => $this->service_type,
            'rental_type' => $this->rental_type,
            'pickup_address' => $this->pickup_address,
            'dropoff_address' => $this->dropoff_address,
            'pickup_at' => $this->pickup_at?->toIso8601String(),
            'return_at' => $this->return_at?->toIso8601String(),
            'ends_at' => $this->pickup_at ? $this->endsAt()->toIso8601String() : null,
            'passengers' => $this->passengers,
            'vehicle_id' => $this->vehicle_id,
            'vehicle' => $this->rel('vehicle')?->name,
            'vehicle_slug' => $this->rel('vehicle')?->slug,
            'driver_id' => $this->driver_id,
            'driver' => $this->rel('driver')?->name,
            'driver_response' => $this->driver_response,
            'offer_expires_at' => $this->offer_expires_at?->toIso8601String(),
            'trip_status' => $this->trip_status,
            'estimated_price' => $this->estimated_price,
            'final_price' => $this->final_price,
            'total' => $this->total(),
            'paid_amount' => (int) $this->paid_amount,
            'outstanding' => $this->outstandingAmount(),
            'source' => $this->source,
            'channel_label' => self::CHANNEL_LABELS[$this->channel()] ?? null,
            'agent_id' => $this->agent_id,
            'created_at' => $this->created_at?->toIso8601String(),
        ];

        if ($full) {
            $data += [
                'pickup_map_url' => $this->pickup_map_url,
                'dropoff_map_url' => $this->dropoff_map_url,
                'pickup_lat' => $this->pickup_lat,
                'pickup_lng' => $this->pickup_lng,
                'dropoff_lat' => $this->dropoff_lat,
                'dropoff_lng' => $this->dropoff_lng,
                'distance_km' => $this->distance_km,
                'note' => $this->note,
                'price_breakdown' => $this->price_breakdown ?? [],
                'price_adjustments' => $this->price_adjustments ?? [],
                'deposit' => $this->depositAmount(),
                'confirmed_by' => $this->rel('confirmer')?->name,
                'confirmed_at' => $this->confirmed_at?->toIso8601String(),
                'admin_note' => $this->admin_note,
                'cancel_reason' => $this->cancel_reason,
                'uncollected_reason' => $this->uncollected_reason,
                'customer_link' => \App\Services\Omnichannel::siteUrl($this->customerPath()),
                'assigned_at' => $this->assigned_at?->toIso8601String(),
                'agent' => $this->agent_id && $this->rel('agent') ? [
                    'id' => $this->agent->id,
                    'code' => $this->agent->code,
                    'name' => $this->agent->name,
                    'status' => $this->agent->status,
                    'rate' => $this->agent_rate !== null ? (float) $this->agent_rate : null,
                    'commission' => $this->rel('agentCommission')?->toAdminArray(),
                ] : null,
                'odometer_start' => $this->odometer_start,
                'odometer_end' => $this->odometer_end,
                'trip_events' => $this->relationLoaded('tripEvents') ? $this->tripEvents->map(fn (TripEvent $e) => [
                    'status' => $e->status, 'label' => TripEvent::LABELS[$e->status] ?? $e->status, 'at' => $e->created_at?->toIso8601String(),
                    'lat' => $e->lat, 'lng' => $e->lng, 'odometer' => $e->odometer, 'note' => $e->note,
                ]) : [],
                // URLs are built by each portal (the files are served from an authenticated endpoint).
                'media' => $this->relationLoaded('media') ? $this->media->map(fn (TripMedia $m) => $m->toArrayFor('')) : [],
                'payments' => $this->payments->sortByDesc('id')->values()->map(fn (Payment $p) => [
                    'id' => $p->id,
                    'provider' => $p->provider,
                    'method' => $p->method,
                    'plan' => $p->plan,
                    'amount' => $p->amountBaht(),
                    'status' => $p->status,
                    'reference_id' => $p->reference_id,
                    'paid_at' => $p->paid_at?->toIso8601String(),
                    'created_at' => $p->created_at?->toIso8601String(),
                ]),
            ];
        }

        return $data;
    }
}
