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
            'cash_due_days' => 1,        // working days to hand over cash collected from customers
        ],
        // Omnichannel: which channels are on, and the customer notification for each booking event.
        // Placeholders: {name} {code} {vehicle} {pickup_at} {pickup} {dropoff} {total} {paid}
        // {outstanding} {driver} {driver_phone} {plate} {reason} {link}
        'omni_channels' => [
            'line' => ['enabled' => true],
            'facebook' => ['enabled' => true],
            'whatsapp' => ['enabled' => true],
            'wechat' => ['enabled' => true],
            'sms' => ['enabled' => true],
            'phone' => ['enabled' => true],
        ],
        'omni_notify' => [
            'booking_created' => ['enabled' => true, 'template' => 'สวัสดีคุณ{name} AP756 ได้รับการจองเลขที่ {code} แล้ว ({vehicle} · {pickup_at}) ยอด {total} ชำระเงินได้ที่ {link}'],
            'payment_received' => ['enabled' => true, 'template' => 'ได้รับชำระเงินการจอง {code} แล้ว ชำระแล้ว {paid} คงเหลือ {outstanding} ดูการจองได้ที่ {link} ขอบคุณค่ะ'],
            'price_confirmed' => ['enabled' => true, 'template' => 'ยืนยันราคาการจอง {code} แล้ว ราคาสุทธิ {total} ดูรายละเอียด {link}'],
            'booking_confirmed' => ['enabled' => true, 'template' => 'ยืนยันการจอง {code} เรียบร้อย รับวันที่ {pickup_at} ที่ {pickup}'],
            'driver_assigned' => ['enabled' => true, 'template' => 'คนขับของคุณสำหรับการจอง {code}: {driver} โทร {driver_phone} · {vehicle} ทะเบียน {plate}'],
            'driver_on_way' => ['enabled' => true, 'template' => 'คนขับ {driver} กำลังเดินทางไปรับคุณ ติดตามสถานะได้ที่ {link}'],
            'driver_arrived' => ['enabled' => true, 'template' => 'คนขับถึงจุดรับแล้ว ({pickup}) ทะเบียน {plate} โทร {driver_phone}'],
            'trip_completed' => ['enabled' => true, 'template' => 'ส่งถึงปลายทางเรียบร้อย ขอบคุณที่ใช้บริการ AP756 Luxury Van ค่ะ ใบเสร็จและรายละเอียด {link}'],
            'booking_cancelled' => ['enabled' => true, 'template' => 'การจอง {code} ถูกยกเลิกแล้ว ({reason}) สอบถามเพิ่มเติมตอบกลับข้อความนี้ได้เลยค่ะ'],
        ],
        'omni_quick_replies' => [
            'items' => [
                ['label' => 'ทักทาย', 'text' => 'สวัสดีค่ะ AP756 Luxury Van ยินดีให้บริการค่ะ สนใจเดินทางวันไหน จากที่ไหนไปที่ไหนคะ'],
                ['label' => 'ขอข้อมูลจอง', 'text' => 'รบกวนแจ้ง วันเวลารับ จุดรับ-จุดส่ง จำนวนผู้โดยสาร และเบอร์โทรติดต่อด้วยค่ะ'],
                ['label' => 'ขอบคุณ', 'text' => 'ขอบคุณที่ใช้บริการ AP756 Luxury Van ค่ะ'],
            ],
        ],
        // AI chatbot in the Omnichannel inbox (needs ANTHROPIC_API_KEY in .env to run).
        'omni_ai' => [
            'enabled' => true,
            'bot_name' => 'น้องเอพี',
            // Extra facts the bot may use (policies, FAQ). Plain text, one fact per line.
            'knowledge' => "บริการ: รับส่งสนามบิน (สุวรรณภูมิ ดอนเมือง อู่ตะเภา), งานธุรกิจ, ทริปส่วนตัว เหมาชั่วโมงหรือรายวัน\nราคารวมคนขับ น้ำมัน แล้ว ค่าทางด่วนและที่จอดรถตามจริง\nจองล่วงหน้าอย่างน้อย 2 ชั่วโมง ชำระมัดจำ 30% หรือเต็มจำนวนผ่านบัตรหรือ QR PromptPay\nทีมงานจะยืนยันราคาสุทธิอีกครั้งหลังชำระเงิน",
        ],
        // Agent Program: referral links/codes and monthly commission payouts.
        'agent_program' => [
            'enabled' => true,
            'default_rate' => 10,   // % of what the customer paid
            'hold_days' => 7,       // after the trip is completed, before a commission can be approved
            'cookie_days' => 30,    // how long the website remembers a referral link
        ],
        // Homepage "Thai Journey" scroll band: one painted scene per province (art is drawn in code,
        // keyed by `key`). The CMS turns the band and each scene on or off, reorders them and edits the text.
        'thai_journey' => [
            'enabled' => true,
            'scenes' => [
                [
                    'key' => 'bangkok', 'enabled' => true, 'city' => 'กรุงเทพฯ', 'km' => 'จุดเริ่มต้น',
                    'eyebrow' => 'รับส่งสนามบิน', 'title' => 'เริ่มต้นทริปจากหน้าประตูบ้าน',
                    'desc' => 'รับตรงเวลาที่สุวรรณภูมิ ดอนเมือง อู่ตะเภา หรือหน้าโรงแรม คนขับรอรับพร้อมป้ายชื่อ',
                    'perks' => ['รับส่งสนามบิน', 'รอรับพร้อมป้ายชื่อ', 'คนขับแต่งกายสุภาพ'],
                ],
                [
                    'key' => 'pattaya', 'enabled' => true, 'city' => 'พัทยา', 'km' => '~147 กม.',
                    'eyebrow' => 'ทะเลตะวันออก', 'title' => 'ถึงพัทยาใน 2 ชั่วโมง',
                    'desc' => 'นั่งสบายในห้องโดยสาร Alphard กับคนขับที่ชำนาญเส้นทาง พาถึงทะเลตะวันออกทันชมพระอาทิตย์ตก',
                    'perks' => ['ประกันภัยชั้น 1', 'ติดตาม GPS ตลอดทาง', 'ชำนาญเส้นทาง'],
                ],
                [
                    'key' => 'khaoyai', 'enabled' => true, 'city' => 'เขาใหญ่', 'km' => '~180 กม.',
                    'eyebrow' => 'ขุนเขาและผืนป่า', 'title' => 'สูดอากาศดีที่เขาใหญ่',
                    'desc' => 'เหมารถรายวันเที่ยวเขาใหญ่ ผืนป่ามรดกโลก ปล่อยเรื่องทางขึ้นเขาให้คนขับ แล้วนั่งชมวิวได้เต็มที่',
                    'perks' => ['เหมารายวัน', 'ทริปส่วนตัว', 'ราคารวมคนขับและน้ำมัน'],
                ],
                [
                    'key' => 'huahin', 'enabled' => true, 'city' => 'หัวหิน', 'km' => '~200 กม.',
                    'eyebrow' => 'ทริปครอบครัว', 'title' => 'วันพักผ่อนริมทะเลหัวหิน',
                    'desc' => 'เหมารถรายวัน แวะเที่ยวได้ตามใจ ทั้งครอบครัวพร้อมกระเป๋าเต็มคันก็ยังนั่งสบาย',
                    'perks' => ['เหมารายวัน', 'รถสะอาด ฆ่าเชื้อทุกเที่ยว', 'ทริปครอบครัว · กอล์ฟ'],
                ],
                [
                    'key' => 'chiangmai', 'enabled' => true, 'city' => 'เชียงใหม่', 'km' => '~700 กม.',
                    'eyebrow' => 'ขึ้นเหนือ', 'title' => 'ทางไกลแค่ไหนก็นั่งสบาย',
                    'desc' => 'ไปได้ทั่วไทย ถึงดอยใต้ฟ้าเต็มดาว ประเมินราคาอัตโนมัติ รู้ราคาก่อนจอง',
                    'perks' => ['ไปได้ทั่วไทย', 'ราคาโปร่งใส', 'ไม่มีค่าใช้จ่ายแอบแฝง'],
                ],
            ],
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

            $value = array_replace(self::DEFAULTS[$key] ?? [], $row?->value ?? []);

            return $key === 'thai_journey' ? self::normaliseJourney($value) : $value;
        });
    }

    /** Saved order first, each scene filled from its defaults; a scene added later in code goes in (shown) after the one it follows in the defaults. */
    private static function normaliseJourney(array $v): array
    {
        $defaults = collect(self::DEFAULTS['thai_journey']['scenes'])->keyBy('key');
        $scenes = collect($v['scenes'] ?? [])
            ->filter(fn ($s) => is_array($s) && $defaults->has($s['key'] ?? null))
            ->unique('key')
            ->map(fn ($s) => array_replace($defaults[$s['key']], $s))
            ->values();
        $before = null;
        foreach ($defaults as $k => $d) {
            if (! $scenes->contains('key', $k)) {
                $at = $before === null ? 0 : $scenes->search(fn ($s) => $s['key'] === $before) + 1;
                $scenes->splice($at, 0, [$d]);
            }
            $before = $k;
        }

        return ['enabled' => (bool) ($v['enabled'] ?? true), 'scenes' => $scenes->all()];
    }

    public static function put(string $key, array $value, ?int $userId = null): void
    {
        static::updateOrCreate(['key' => $key], ['value' => $value, 'updated_by' => $userId]);
        Cache::forget("setting:$key");
    }
}
