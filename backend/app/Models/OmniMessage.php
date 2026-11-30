<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmniMessage extends Model
{
    public const UPDATED_AT = null;

    public const EVENT_LABELS = [
        'booking_created' => 'จองสำเร็จ',
        'payment_received' => 'รับชำระเงินแล้ว',
        'price_confirmed' => 'ยืนยันราคา',
        'booking_confirmed' => 'ยืนยันการจอง',
        'driver_assigned' => 'ได้คนขับแล้ว',
        'driver_on_way' => 'คนขับกำลังไป',
        'driver_arrived' => 'คนขับถึงจุดรับ',
        'trip_completed' => 'ส่งถึงปลายทาง',
        'booking_cancelled' => 'ยกเลิกการจอง',
    ];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function toAdminArray(): array
    {
        return [
            'id' => $this->id,
            'direction' => $this->direction,
            'kind' => $this->kind,
            'sender' => $this->sender ?? ($this->direction === 'in' ? 'customer' : ($this->user_id ? 'staff' : 'system')),
            'body' => $this->body,
            'event' => $this->event,
            'event_label' => $this->event ? (self::EVENT_LABELS[$this->event] ?? $this->event) : null,
            'delivery' => $this->delivery,
            'error' => $this->error,
            'user' => $this->relationLoaded('user') ? $this->user?->name : null,
            'booking_code' => $this->relationLoaded('booking') ? $this->booking?->code : null,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
