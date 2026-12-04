<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Expense extends Model
{
    public const CATEGORIES = [
        'fuel' => 'น้ำมัน',
        'toll' => 'ทางด่วน',
        'parking' => 'ค่าจอดรถ',
        'maintenance' => 'ซ่อมบำรุง',
        'salary' => 'ค่าจ้างคนขับ',
        'insurance' => 'ประกัน/ภาษีรถ',
        'marketing' => 'การตลาด',
        'office' => 'สำนักงาน',
        'commission' => 'ค่าคอมมิชชั่น Agent',
        'other' => 'อื่น ๆ',
    ];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['spent_on' => 'date', 'reviewed_at' => 'datetime', 'from_driver' => 'boolean'];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(Driver::class);
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function toAdminArray(): array
    {
        return [
            'id' => $this->id,
            'spent_on' => $this->spent_on?->toDateString(),
            'category' => $this->category,
            'category_label' => self::CATEGORIES[$this->category] ?? $this->category,
            'description' => $this->description,
            'amount' => $this->amount,
            'vat_amount' => $this->vat_amount,
            'withholding_tax' => $this->withholding_tax,
            'vendor' => $this->vendor,
            'receipt_no' => $this->receipt_no,
            'booking_code' => $this->booking?->code,
            'driver_id' => $this->driver_id,
            'driver' => $this->driver?->name,
            'vehicle_id' => $this->vehicle_id,
            'vehicle' => $this->vehicle?->name,
            'created_by' => $this->creator?->name,
            'status' => $this->status,
            'liters' => $this->liters !== null ? (float) $this->liters : null,
            'odometer' => $this->odometer,
            'has_receipt' => (bool) $this->receipt_path,
            'reject_reason' => $this->reject_reason,
            'from_driver' => (bool) $this->from_driver,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
