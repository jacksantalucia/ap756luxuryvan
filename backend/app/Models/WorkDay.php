<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One driver's working day: clock in/out, vehicle used, OT and allowance. */
class WorkDay extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['work_date' => 'date', 'clock_in' => 'datetime', 'clock_out' => 'datetime', 'reviewed_at' => 'datetime'];
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(Driver::class);
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    /** Minutes worked so far (live while clocked in). */
    public function workedMinutes(): int
    {
        if (! $this->clock_in) {
            return 0;
        }

        $end = $this->clock_out ?? now();

        // Work counts from the customer's pick-up time, which can still be ahead.
        return $end->lte($this->clock_in) ? 0 : (int) $this->clock_in->diffInMinutes($end, true);
    }

    public function toPortalArray(): array
    {
        return [
            'id' => $this->id,
            'date' => $this->work_date?->toDateString(),
            'clock_in' => $this->clock_in?->toIso8601String(),
            'clock_out' => $this->clock_out?->toIso8601String(),
            'worked_minutes' => $this->workedMinutes(),
            'regular_minutes' => $this->regular_minutes,
            'ot_minutes' => $this->ot_minutes,
            'ot_amount' => $this->ot_amount,
            'allowance' => $this->allowance,
            'status' => $this->status,
            'reject_reason' => $this->reject_reason,
            'vehicle_id' => $this->vehicle_id,
            'vehicle' => $this->relationLoaded('vehicle') ? $this->vehicle?->name : null,
            'plate_no' => $this->plate_no,
        ];
    }
}
