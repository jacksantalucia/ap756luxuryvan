<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

/** Key/value site settings edited in the CMS (contacts, hero text, ...). */
class Setting extends Model
{
    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    protected function casts(): array
    {
        return ['value' => 'array'];
    }

    /** Defaults used until the CMS saves a value. */
    public const DEFAULTS = [
        'contact' => [
            'phones' => [
                ['label' => '089-448-4888', 'tel' => '0894484888'],
                ['label' => '096-194-8595', 'tel' => '0961948595'],
            ],
            'facebook' => 'https://www.facebook.com/ap756luxuryvan',
            'line_id' => '@ap756',
            'line_url' => 'https://line.me/R/ti/p/@ap756',
            'whatsapp' => 'https://wa.me/66894484888',
            'wechat_id' => 'AP756LuxuryVan',
            'email' => null,
            'address' => null,
        ],
        'hero' => [
            'eyebrow' => 'AP756 LUXURY VAN',
            'title' => 'เช่ารถตู้ VIP พร้อมคนขับ',
            'subtitle' => 'รับส่งสนามบิน งานธุรกิจ และทริปส่วนตัว รถสะอาด คนขับมืออาชีพ',
        ],
        'driver_rules' => [
            'offer_minutes' => 15,       // time a driver has to accept an assigned job
            'regular_hours' => 10,       // per day, before OT
            'ot_rate' => 150,            // THB per OT hour
            'allowance' => 200,          // out-of-town allowance per day
            'allowance_min_km' => 100,   // a trip this long (or a daily rental) earns the allowance
        ],
        'company' => [
            'legal_name' => 'AP756 Luxury Van',
            'tax_id' => null,
            'address' => null,
            'vat_registered' => true,
            'vat_rate' => 7,
        ],
    ];

    public static function get(string $key): array
    {
        return Cache::remember("setting:$key", 300, function () use ($key) {
            $row = static::find($key);

            return array_replace(self::DEFAULTS[$key] ?? [], $row?->value ?? []);
        });
    }

    public static function put(string $key, array $value, ?int $userId = null): void
    {
        static::updateOrCreate(['key' => $key], ['value' => $value, 'updated_by' => $userId]);
        Cache::forget("setting:$key");
    }
}
