<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Work item for staff from the chat channels:
 *  - new_order: a customer paid for a booking the AI bot created in chat;
 *  - handoff:   the bot passed the conversation to a person.
 */
class Ticket extends Model
{
    public const TYPES = ['new_order', 'handoff'];

    public const TYPE_LABELS = ['new_order' => 'ออเดอร์ใหม่จากแชท', 'handoff' => 'ส่งต่อจากบอท'];

    public const STATUSES = ['open', 'in_progress', 'done'];

    public const STATUS_LABELS = ['open' => 'รอรับงาน', 'in_progress' => 'กำลังดำเนินการ', 'done' => 'เสร็จแล้ว'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['closed_at' => 'datetime'];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function toAdminArray(): array
    {
        $b = $this->relationLoaded('booking') ? $this->booking : null;
        $c = $this->relationLoaded('conversation') ? $this->conversation : null;

        return [
            'id' => $this->id,
            'type' => $this->type,
            'type_label' => self::TYPE_LABELS[$this->type] ?? $this->type,
            'status' => $this->status,
            'status_label' => self::STATUS_LABELS[$this->status] ?? $this->status,
            'title' => $this->title,
            'detail' => $this->detail,
            'booking' => $b ? [
                'code' => $b->code,
                'status' => $b->status,
                'status_label' => Booking::STATUS_LABELS[$b->status] ?? $b->status,
                'price_status' => $b->price_status,
                'total' => $b->total(),
                'paid_amount' => (int) $b->paid_amount,
                'pickup_at' => $b->pickup_at?->toIso8601String(),
                'customer_name' => $b->customer_name,
            ] : null,
            'conversation' => $c ? [
                'id' => $c->id,
                'display_name' => $c->display_name,
                'channel' => $c->channel,
                'channel_label' => Conversation::CHANNEL_LABELS[$c->channel] ?? $c->channel,
            ] : null,
            'assignee' => $this->relationLoaded('assignee') && $this->assignee ? ['id' => $this->assignee->id, 'name' => $this->assignee->name] : null,
            'created_at' => $this->created_at?->toIso8601String(),
            'closed_at' => $this->closed_at?->toIso8601String(),
        ];
    }
}
