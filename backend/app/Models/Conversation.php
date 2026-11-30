<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** One customer thread on one channel (LINE OA, Messenger, WhatsApp, WeChat, SMS or phone). */
class Conversation extends Model
{
    public const CHANNELS = ['line', 'facebook', 'whatsapp', 'wechat', 'sms', 'phone'];

    public const CHANNEL_LABELS = [
        'line' => 'LINE OA',
        'facebook' => 'Messenger',
        'whatsapp' => 'WhatsApp',
        'wechat' => 'WeChat',
        'sms' => 'SMS',
        'phone' => 'โทรศัพท์',
    ];

    public const STATUSES = ['open', 'pending', 'closed'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['last_message_at' => 'datetime', 'bot_enabled' => 'boolean'];
    }

    public function messages(): HasMany
    {
        return $this->hasMany(OmniMessage::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function toAdminArray(): array
    {
        return [
            'id' => $this->id,
            'channel' => $this->channel,
            'channel_label' => self::CHANNEL_LABELS[$this->channel] ?? $this->channel,
            'external_id' => $this->external_id,
            'display_name' => $this->display_name,
            'phone' => $this->phone,
            'status' => $this->status,
            'unread' => $this->unread,
            'bot_enabled' => (bool) $this->bot_enabled,
            'bot_paused_reason' => $this->bot_paused_reason,
            'last_message_at' => $this->last_message_at?->toIso8601String(),
            'last_preview' => $this->last_preview,
            'customer' => $this->relationLoaded('customer') && $this->customer
                ? ['id' => $this->customer->id, 'name' => $this->customer->name, 'phone' => $this->customer->phone, 'tier' => $this->customer->tier]
                : null,
            'booking_code' => $this->relationLoaded('booking') ? $this->booking?->code : null,
            'assignee' => $this->relationLoaded('assignee') && $this->assignee ? ['id' => $this->assignee->id, 'name' => $this->assignee->name] : null,
        ];
    }
}
