<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Monthly commission payout to one agent, after 3% withholding tax. */
class AgentPayout extends Model
{
    public const WHT_RATE = 3;

    public const STATUS_LABELS = ['draft' => 'รอโอน', 'paid' => 'โอนแล้ว'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['withholding_tax' => 'float', 'net' => 'float', 'paid_at' => 'datetime'];
    }

    public function agent(): BelongsTo
    {
        return $this->belongsTo(Agent::class);
    }

    public function commissions(): HasMany
    {
        return $this->hasMany(AgentCommission::class, 'payout_id');
    }

    public function toAdminArray(bool $fullAccount = false): array
    {
        $a = $this->relationLoaded('agent') ? $this->agent : null;

        return [
            'id' => $this->id,
            'period' => $this->period,
            'agent' => $a ? [
                'id' => $a->id, 'code' => $a->code, 'name' => $a->name, 'type' => $a->type,
                'tax_id' => $a->tax_id, 'bank_name' => $a->bank_name, 'bank_account_name' => $a->bank_account_name,
                'bank_account' => $fullAccount ? $a->bank_account_no : $a->maskedAccount(),
            ] : null,
            'count' => $this->commissions_count ?? ($this->relationLoaded('commissions') ? $this->commissions->count() : null),
            'gross' => $this->gross,
            'withholding_tax' => $this->withholding_tax,
            'net' => $this->net,
            'status' => $this->status,
            'status_label' => self::STATUS_LABELS[$this->status] ?? $this->status,
            'paid_at' => $this->paid_at?->toIso8601String(),
            'transfer_ref' => $this->transfer_ref,
        ];
    }
}
