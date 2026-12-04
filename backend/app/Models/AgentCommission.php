<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Commission for one referred booking:
 *  pending  → the customer paid; waits until the trip is completed + hold days (eligible_at);
 *  approved → a manager approved it; goes into the next monthly payout;
 *  paid     → transferred in a payout;
 *  void     → the booking was cancelled/expired or the agent was removed from it.
 */
class AgentCommission extends Model
{
    public const STATUS_LABELS = ['pending' => 'รอ', 'ready' => 'พร้อมอนุมัติ', 'approved' => 'อนุมัติแล้ว', 'paid' => 'จ่ายแล้ว', 'void' => 'ยกเลิก'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['rate' => 'float', 'eligible_at' => 'datetime', 'approved_at' => 'datetime'];
    }

    public function agent(): BelongsTo
    {
        return $this->belongsTo(Agent::class);
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function payout(): BelongsTo
    {
        return $this->belongsTo(AgentPayout::class, 'payout_id');
    }

    public function isReady(): bool
    {
        return $this->status === 'pending' && $this->eligible_at && $this->eligible_at->isPast();
    }

    /** Status shown in the back office: a pending commission past its hold time is "ready". */
    public function displayStatus(): string
    {
        return $this->isReady() ? 'ready' : $this->status;
    }

    public static function amountFor(int $base, float $rate): int
    {
        return (int) round($base * $rate / 100);
    }

    public function toAdminArray(): array
    {
        $b = $this->relationLoaded('booking') ? $this->booking : null;
        $st = $this->displayStatus();

        return [
            'id' => $this->id,
            'agent_id' => $this->agent_id,
            'agent' => $this->relationLoaded('agent') ? $this->agent?->only(['id', 'code', 'name']) : null,
            'booking' => $b ? [
                'code' => $b->code,
                'customer_name' => $b->customer_name,
                'vehicle' => $b->relationLoaded('vehicle') ? $b->vehicle?->name : null,
                'pickup_at' => $b->pickup_at?->toIso8601String(),
                'status' => $b->status,
                'status_label' => Booking::STATUS_LABELS[$b->status] ?? $b->status,
            ] : null,
            'base_amount' => $this->base_amount,
            'rate' => $this->rate,
            'amount' => $this->amount,
            'status' => $st,
            'status_label' => self::STATUS_LABELS[$st] ?? $st,
            'eligible_at' => $this->eligible_at?->toIso8601String(),
            'void_reason' => $this->void_reason,
            'approved_at' => $this->approved_at?->toIso8601String(),
            'payout_id' => $this->payout_id,
        ];
    }
}
