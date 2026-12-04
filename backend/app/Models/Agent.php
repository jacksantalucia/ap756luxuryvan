<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A person or company that refers customers with a link or code (Agent Program). */
class Agent extends Model
{
    public const STATUSES = ['pending', 'active', 'suspended', 'rejected'];

    public const STATUS_LABELS = ['pending' => 'รออนุมัติ', 'active' => 'ใช้งาน', 'suspended' => 'ระงับ', 'rejected' => 'ไม่อนุมัติ'];

    public const TYPE_LABELS = ['person' => 'บุคคล', 'company' => 'บริษัท'];

    protected $guarded = ['id'];

    protected $hidden = ['bank_account_no'];

    protected function casts(): array
    {
        return [
            'bank_account_no' => 'encrypted',
            'commission_rate' => 'float',
            'approved_at' => 'datetime',
            'accepted_terms_at' => 'datetime',
        ];
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    public function commissions(): HasMany
    {
        return $this->hasMany(AgentCommission::class);
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public static function defaultRate(): float
    {
        return (float) (Setting::get('agent_program')['default_rate'] ?? 10);
    }

    public function effectiveRate(): float
    {
        return $this->commission_rate ?? self::defaultRate();
    }

    public static function nextCode(): string
    {
        $last = static::whereNotNull('code')->pluck('code')
            ->map(fn ($c) => (int) preg_replace('/\D/', '', $c))->max() ?? 0;

        return sprintf('AG-%04d', $last + 1);
    }

    /** Digits only, for comparing phone numbers. */
    public static function phoneKey(?string $phone): string
    {
        $d = preg_replace('/\D/', '', (string) $phone);

        return str_starts_with($d, '66') && strlen($d) === 11 ? '0'.substr($d, 2) : $d;
    }

    public function maskedAccount(): ?string
    {
        $no = preg_replace('/\D/', '', (string) $this->bank_account_no);

        return $no === '' ? null : '••••'.substr($no, -4);
    }

    /** @param  array{jobs?:int,sales?:int,commission?:int,unpaid?:int}  $stats */
    public function toAdminArray(bool $fullAccount = false, array $stats = []): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'type' => $this->type,
            'type_label' => self::TYPE_LABELS[$this->type] ?? $this->type,
            'name' => $this->name,
            'contact_name' => $this->contact_name,
            'phone' => $this->phone,
            'email' => $this->email,
            'line_id' => $this->line_id,
            'tax_id' => $this->tax_id,
            'address' => $this->address,
            'bank_name' => $this->bank_name,
            'bank_account' => $fullAccount ? $this->bank_account_no : $this->maskedAccount(),
            'bank_account_full' => $fullAccount,
            'bank_account_name' => $this->bank_account_name,
            'commission_rate' => $this->commission_rate,
            'effective_rate' => $this->effectiveRate(),
            'status' => $this->status,
            'status_label' => self::STATUS_LABELS[$this->status] ?? $this->status,
            'note' => $this->note,
            'approved_by' => $this->relationLoaded('approver') ? $this->approver?->name : null,
            'approved_at' => $this->approved_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'stats' => $stats + ['jobs' => 0, 'sales' => 0, 'commission' => 0, 'unpaid' => 0],
        ];
    }
}
