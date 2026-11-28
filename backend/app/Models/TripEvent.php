<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TripEvent extends Model
{
    public const UPDATED_AT = null;

    /** Trip steps in order (driver portal). */
    public const STEPS = ['started', 'arrived', 'picked_up', 'dropped_off', 'closed'];

    public const LABELS = [
        'started' => 'เริ่มงาน (กำลังไปรับ)',
        'arrived' => 'ถึงจุดรับ',
        'picked_up' => 'รับผู้โดยสาร',
        'dropped_off' => 'ส่งถึงปลายทาง',
        'closed' => 'ปิดงาน',
    ];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime', 'lat' => 'float', 'lng' => 'float'];
    }
}
