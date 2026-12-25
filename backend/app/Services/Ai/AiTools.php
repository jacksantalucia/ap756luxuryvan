<?php

namespace App\Services\Ai;

use App\Http\Requests\StoreBookingRequest;
use App\Models\Booking;
use App\Models\Conversation;
use App\Models\OmniMessage;
use App\Models\Vehicle;
use App\Services\BookingCreator;
use App\Services\MapLinkParser;
use App\Services\Omnichannel;
use App\Services\PricingService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/**
 * The bot's tools. Every tool works only on this conversation's data, prices come
 * from PricingService, and nothing here can confirm, cancel, discount or refund.
 * Inputs are re-validated here even though the tools are declared strict.
 */
class AiTools
{
    /** Bookings the bot may create per conversation per day (abuse guard). */
    public const MAX_BOOKINGS_PER_DAY = 3;

    /** Set when handoff_to_staff ran; the agent stops the loop. */
    public ?string $handoffReason = null;

    public function __construct(
        private Conversation $conversation,
        private PricingService $pricing,
        private MapLinkParser $maps,
        private BookingCreator $creator,
        private Omnichannel $omni,
    ) {}

    public static function definitions(): array
    {
        $nullableString = fn (string $desc) => ['type' => ['string', 'null'], 'description' => $desc];
        $trip = [
            'service_type' => ['type' => 'string', 'enum' => ['airport', 'business', 'private'], 'description' => 'airport = รับส่งสนามบิน, business = งานธุรกิจ, private = ทริปส่วนตัว'],
            'rental_type' => ['type' => 'string', 'enum' => ['transfer', 'hourly', 'daily'], 'description' => 'transfer = เที่ยวเดียว, hourly = เหมาชั่วโมง, daily = เหมารายวัน'],
            'pickup_at' => ['type' => 'string', 'description' => 'วันเวลารับ เวลาประเทศไทย รูปแบบ YYYY-MM-DD HH:MM'],
            'return_at' => $nullableString('วันเวลาสิ้นสุด (YYYY-MM-DD HH:MM) จำเป็นสำหรับ hourly และ daily, null สำหรับ transfer'),
            'passengers' => ['type' => 'integer', 'description' => 'จำนวนผู้โดยสาร 1-20'],
            'pickup_map_url' => $nullableString('ลิงก์ Google Maps ของจุดรับ ถ้าลูกค้าส่งมา'),
            'dropoff_map_url' => $nullableString('ลิงก์ Google Maps ของจุดส่ง ถ้าลูกค้าส่งมา'),
        ];
        $obj = fn (array $props) => ['type' => 'object', 'properties' => $props, 'required' => array_keys($props), 'additionalProperties' => false];

        return [
            [
                'name' => 'list_vehicles',
                'description' => 'รายการรถที่ให้บริการ จำนวนที่นั่ง กระเป๋า และราคาเริ่มต้น ใช้เมื่อลูกค้าถามเรื่องรถหรือราคาคร่าวๆ',
                'strict' => true,
                'inputSchema' => $obj([]),
            ],
            [
                'name' => 'get_quote',
                'description' => 'คำนวณราคาประเมินจากระบบ ราคาที่บอกลูกค้าต้องมาจากเครื่องมือนี้เท่านั้น vehicle เป็น null เพื่อดูทุกรุ่นที่นั่งพอ',
                'strict' => true,
                'inputSchema' => $obj(['vehicle' => $nullableString('slug ของรถจาก list_vehicles หรือ null'), ...$trip]),
            ],
            [
                'name' => 'create_booking',
                'description' => 'สร้างการจองสถานะรอชำระเงิน ใช้เมื่อลูกค้ายืนยันว่าจะจองและให้ข้อมูลครบแล้ว (ชื่อ เบอร์ วันเวลา จุดรับ จุดส่ง รุ่นรถ จำนวนคน) ทวนรายละเอียดและราคากับลูกค้าก่อนเรียก ระบบจะส่งเลขที่จองและลิงก์ชำระเงินให้ลูกค้าเอง',
                'strict' => true,
                'inputSchema' => $obj([
                    'vehicle' => ['type' => 'string', 'description' => 'slug ของรถ'],
                    ...$trip,
                    'customer_name' => ['type' => 'string', 'description' => 'ชื่อ-นามสกุลผู้จอง'],
                    'phone' => ['type' => 'string', 'description' => 'เบอร์โทรผู้จอง'],
                    'pickup_address' => ['type' => 'string', 'description' => 'จุดรับ'],
                    'dropoff_address' => ['type' => 'string', 'description' => 'จุดส่ง'],
                    'note' => $nullableString('หมายเหตุ เช่น เที่ยวบิน จำนวนกระเป๋า'),
                ]),
            ],
            [
                'name' => 'send_booking_link',
                'description' => 'ส่งลิงก์ให้ลูกค้า: booking_form = ลิงก์จองบนเว็บ (ให้ลูกค้ากรอกเอง), payment = ลิงก์ชำระเงิน/ดูสถานะของการจองที่ระบุ',
                'strict' => true,
                'inputSchema' => $obj([
                    'type' => ['type' => 'string', 'enum' => ['booking_form', 'payment']],
                    'booking_code' => $nullableString('เลขที่จอง จำเป็นเมื่อ type = payment'),
                ]),
            ],
            [
                'name' => 'lookup_booking',
                'description' => 'ดูสถานะการจองของลูกค้าในแชทนี้ (ดูได้เฉพาะการจองของลูกค้าคนนี้)',
                'strict' => true,
                'inputSchema' => $obj(['booking_code' => $nullableString('เลขที่จอง หรือ null เพื่อดูการจองล่าสุดทั้งหมดของลูกค้า')]),
            ],
            [
                'name' => 'handoff_to_staff',
                'description' => 'ส่งต่อให้เจ้าหน้าที่ แล้วหยุดตอบ ใช้เมื่อ: ลูกค้าไม่พอใจหรือร้องเรียน, ขอส่วนลดหรือต่อรองราคา, ขอยกเลิก/เลื่อน/คืนเงิน, ขอให้เจ้าหน้าที่ติดต่อ, หรือเรื่องที่ไม่แน่ใจหรือเครื่องมือทำไม่ได้',
                'strict' => true,
                'inputSchema' => $obj(['reason' => ['type' => 'string', 'description' => 'สรุปสั้นๆ ว่าลูกค้าต้องการอะไร สำหรับเจ้าหน้าที่']]),
            ],
        ];
    }

    /** Runs one tool; returns [resultArray, isError]. */
    public function run(string $name, array $input): array
    {
        try {
            return [match ($name) {
                'list_vehicles' => $this->listVehicles(),
                'get_quote' => $this->getQuote($input),
                'create_booking' => $this->createBooking($input),
                'send_booking_link' => $this->sendLink($input),
                'lookup_booking' => $this->lookupBooking($input),
                'handoff_to_staff' => $this->handoff($input),
                default => throw new \InvalidArgumentException("unknown tool $name"),
            }, false];
        } catch (ValidationException $e) {
            return [['error' => 'ข้อมูลไม่ครบหรือไม่ถูกต้อง', 'fields' => $e->errors()], true];
        } catch (\InvalidArgumentException $e) {
            return [['error' => $e->getMessage()], true];
        }
    }

    private function listVehicles(): array
    {
        return ['vehicles' => Vehicle::where('is_active', true)->orderBy('sort')->get()->map(fn (Vehicle $v) => [
            'slug' => $v->slug,
            'name' => $v->name,
            'seats' => $v->seats,
            'luggage' => $v->luggage,
            'transfer_from' => $v->base_fare,
            'hourly_rate' => $v->hourly_rate,
            'min_hours' => $v->min_hours,
            'daily_rate' => $v->daily_rate,
        ])->values()->all()];
    }

    private function tripRules(): array
    {
        return [
            'service_type' => ['required', 'in:airport,business,private'],
            'rental_type' => ['required', 'in:transfer,hourly,daily'],
            'pickup_at' => ['required', 'date'],
            'return_at' => ['nullable', 'required_unless:rental_type,transfer', 'date', 'after:pickup_at'],
            'passengers' => ['required', 'integer', 'min:1', 'max:20'],
            'pickup_map_url' => ['nullable', 'string', 'max:2000'],
            'dropoff_map_url' => ['nullable', 'string', 'max:2000'],
        ];
    }

    private function getQuote(array $in): array
    {
        $data = Validator::make($in, [...$this->tripRules(), 'vehicle' => ['nullable', 'string']])->validate();
        $pickupAt = Carbon::parse($data['pickup_at']);
        $returnAt = $data['rental_type'] !== 'transfer' && ! empty($data['return_at']) ? Carbon::parse($data['return_at']) : null;
        $from = filled($data['pickup_map_url'] ?? null) ? $this->maps->parse($data['pickup_map_url']) : null;
        $to = filled($data['dropoff_map_url'] ?? null) ? $this->maps->parse($data['dropoff_map_url']) : null;

        $vehicles = Vehicle::where('is_active', true)->orderBy('sort')
            ->when($data['vehicle'] ?? null, fn ($q, $slug) => $q->where('slug', $slug))
            ->get();
        if ($vehicles->isEmpty()) {
            throw new \InvalidArgumentException('ไม่พบรุ่นรถนี้ ใช้ list_vehicles เพื่อดู slug');
        }

        return [
            'quotes' => $vehicles->map(function (Vehicle $v) use ($data, $pickupAt, $returnAt, $from, $to) {
                $q = $this->pricing->estimate($v, $data['rental_type'], $data['service_type'], $pickupAt, $returnAt, $from, $to);

                return [
                    'vehicle' => $v->slug,
                    'name' => $v->name,
                    'fits_passengers' => $v->seats >= $data['passengers'],
                    'total' => $q['total'],
                    'lines' => $q['lines'],
                    'notes' => $q['notes'] ?? [],
                    'distance_km' => $q['distance_km'],
                ];
            })->values()->all(),
            'remark' => 'ราคาประเมิน ทีมงานจะยืนยันราคาสุทธิอีกครั้งหลังชำระเงิน',
        ];
    }

    private function createBooking(array $in): array
    {
        $c = $this->conversation;
        $today = Booking::where('conversation_id', $c->id)->where('source', 'chat')->where('created_at', '>=', now()->subDay())->count();
        if ($today >= self::MAX_BOOKINGS_PER_DAY) {
            throw new \InvalidArgumentException('แชทนี้สร้างการจองครบจำนวนต่อวันแล้ว ให้ส่งต่อเจ้าหน้าที่');
        }

        $in['phone'] = Omnichannel::digits($in['phone'] ?? null) ?? '';
        $request = new StoreBookingRequest;
        $data = Validator::make($in, $request->rules(), $request->messages(), $request->attributes())->validate();

        $booking = $this->creator->create($data, ['source' => 'chat', 'conversation_id' => $c->id], $c->channel);

        // The phone number was only typed into the chat, so it does not prove who this is. The chat is linked to this
        // booking alone, not to the customer with that number: that would open their other bookings and get their messages.
        $c->forceFill(['booking_id' => $booking->id])->save();

        // The booking_created notification (with the payment link) goes to this chat on its own.
        $notified = OmniMessage::where('booking_id', $booking->id)->where('event', 'booking_created')->where('conversation_id', $c->id)->exists();

        return [
            'booking_code' => $booking->code,
            'status' => 'รอชำระเงิน',
            'estimated_total' => $booking->total(),
            'deposit' => $booking->depositAmount(),
            'payment_link_sent' => $notified,
            'next' => $notified
                ? 'ระบบส่งเลขที่จองและลิงก์ชำระเงินให้ลูกค้าแล้ว ไม่ต้องส่งซ้ำ'
                : 'ให้เรียก send_booking_link type=payment เพื่อส่งลิงก์ชำระเงิน',
        ];
    }

    /** Bookings this chat may see: created here, linked to it, or of the customer / phone number that the channel or staff confirmed. */
    private function ownBookings()
    {
        $c = $this->conversation;

        return Booking::query()->where(function ($w) use ($c) {
            $w->where('conversation_id', $c->id);
            if ($c->booking_id) {
                $w->orWhere('id', $c->booking_id);
            }
            if ($c->customer_id) {
                $w->orWhere('customer_id', $c->customer_id);
            }
            if ($c->phone) {
                $w->orWhere('phone', $c->phone);
            }
        });
    }

    private function findOwn(?string $code): ?Booking
    {
        return $code ? $this->ownBookings()->where('code', strtoupper(trim($code)))->first() : null;
    }

    private function sendLink(array $in): array
    {
        $type = $in['type'] ?? '';
        if ($type === 'booking_form') {
            $this->omni->botReply($this->conversation, 'จองรถตู้ออนไลน์ได้ที่ '.Omnichannel::bookingFormUrl($this->conversation->channel).' ระบบคำนวณราคาให้อัตโนมัติค่ะ');

            return ['sent' => true];
        }
        if ($type !== 'payment') {
            throw new \InvalidArgumentException('type ต้องเป็น booking_form หรือ payment');
        }
        $b = $this->findOwn($in['booking_code'] ?? null);
        if (! $b) {
            throw new \InvalidArgumentException('ไม่พบการจองนี้ในข้อมูลของลูกค้าคนนี้');
        }
        if (! in_array($b->status, Booking::ACTIVE_STATUSES, true) || $b->outstandingAmount() <= 0) {
            return ['sent' => false, 'reason' => 'การจองนี้ไม่มียอดที่ต้องชำระ', 'status' => Booking::STATUS_LABELS[$b->status] ?? $b->status];
        }
        $this->omni->botReply($this->conversation, $this->omni->render('การจอง {code} ยอดรวม {total} ชำระแล้ว {paid} คงเหลือ {outstanding} ชำระเงินได้ที่ {link}', $b), $b->id);

        return ['sent' => true, 'booking_code' => $b->code];
    }

    private function lookupBooking(array $in): array
    {
        $code = $in['booking_code'] ?? null;
        $rows = $code ? collect([$this->findOwn($code)])->filter() : $this->ownBookings()->latest('id')->limit(5)->get();
        if ($rows->isEmpty()) {
            return ['bookings' => [], 'note' => $code ? 'ไม่พบเลขที่จองนี้ในข้อมูลของลูกค้าคนนี้' : 'ลูกค้าคนนี้ยังไม่มีการจอง'];
        }
        $rows->each->loadMissing('vehicle');

        return ['bookings' => $rows->map(fn (Booking $b) => [
            'code' => $b->code,
            'status' => Booking::STATUS_LABELS[$b->status] ?? $b->status,
            'price_confirmed' => $b->price_status === 'confirmed',
            'vehicle' => $b->vehicle?->name,
            'pickup_at' => $b->pickup_at?->copy()->timezone(config('app.timezone'))->format('Y-m-d H:i'),
            'pickup' => $b->pickup_address,
            'dropoff' => $b->dropoff_address,
            'total' => $b->total(),
            'paid' => (int) $b->paid_amount,
            'outstanding' => $b->outstandingAmount(),
        ])->values()->all()];
    }

    private function handoff(array $in): array
    {
        $this->handoffReason = mb_substr(trim((string) ($in['reason'] ?? '')) ?: 'ลูกค้าต้องการคุยกับเจ้าหน้าที่', 0, 190);

        return ['handed_off' => true];
    }
}
