<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Conversation;
use App\Models\Ticket;
use Illuminate\Database\UniqueConstraintViolationException;

/** Opens tickets for staff from the chat channels. */
class TicketService
{
    /** A chat booking was paid: staff confirm the price, confirm the job and assign a driver. Once per booking. */
    public function openNewOrder(Booking $b): ?Ticket
    {
        if ($b->source !== 'chat' || Ticket::where('type', 'new_order')->where('booking_id', $b->id)->exists()) {
            return null;
        }
        $b->loadMissing('vehicle');
        $pickup = $b->pickup_at?->copy()->timezone(config('app.timezone'))->format('d/m/Y H:i');

        try {
            return Ticket::create([
                'type' => 'new_order',
                'status' => 'open',
                'booking_id' => $b->id,
                'conversation_id' => $b->conversation_id,
                'title' => "ออเดอร์ใหม่จากแชท {$b->code} · ชำระแล้ว ".number_format((int) $b->paid_amount).' บาท',
                'detail' => "{$b->customer_name} · {$b->vehicle?->name} · รับ {$pickup}\n{$b->pickup_address} → {$b->dropoff_address}\nขั้นตอนต่อไป: ยืนยันราคาสุทธิ → ยืนยันงาน → จัดคนขับ",
            ]);
        } catch (UniqueConstraintViolationException) {
            return null; // the same payment was settled twice at the same moment
        }
    }

    /** The bot handed a conversation to staff. One open hand-off ticket per conversation. */
    public function openHandoff(Conversation $c, string $reason): Ticket
    {
        $open = Ticket::where('type', 'handoff')->where('conversation_id', $c->id)->where('status', '!=', 'done')->first();
        if ($open) {
            $open->update(['detail' => trim(($open->detail ? $open->detail."\n" : '').now()->timezone(config('app.timezone'))->format('d/m H:i').' '.$reason)]);

            return $open;
        }

        return Ticket::create([
            'type' => 'handoff',
            'status' => 'open',
            'conversation_id' => $c->id,
            'booking_id' => $c->booking_id,
            'title' => 'แชทจาก '.$c->display_name.' ต้องการเจ้าหน้าที่',
            'detail' => $reason,
        ]);
    }
}
