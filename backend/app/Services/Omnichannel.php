<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Conversation;
use App\Models\Customer;
use App\Models\OmniMessage;
use App\Models\Setting;
use App\Jobs\AiReplyJob;
use App\Services\Ai\AiAgent;
use App\Services\Omni\ChannelGateway;
use App\Services\Omni\SimulatedGateway;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Unified inbox + customer notifications.
 *  - receive(): an incoming message from any channel (today: the back-office simulator;
 *    later: each platform's webhook) lands in one conversation per channel user.
 *  - reply(): staff answer in the same channel through that channel's gateway.
 *  - notify(): booking events send the customer a templated message on the channel
 *    they last used, falling back to SMS to the booking phone number.
 */
class Omnichannel
{
    /** Events that are sent at most once per booking. */
    private const ONCE = ['booking_created', 'price_confirmed', 'booking_confirmed', 'driver_on_way', 'driver_arrived', 'trip_completed', 'booking_cancelled'];

    public function gateway(string $channel): ChannelGateway
    {
        return match (config("omnichannel.gateways.$channel", 'simulated')) {
            // 'line' => app(LineGateway::class), ... when the real integrations are added
            default => new SimulatedGateway,
        };
    }

    public function isLive(string $channel): bool
    {
        return $channel !== 'phone' && $this->gateway($channel)->isLive();
    }

    public static function digits(?string $phone): ?string
    {
        $d = preg_replace('/[^\d+]/', '', (string) $phone);
        if ($d === '') {
            return null;
        }
        // +66 8x... → 08x...
        return str_starts_with($d, '+66') ? '0'.substr($d, 3) : $d;
    }

    /** Finds the customer by phone, or by LINE ID for LINE conversations. */
    public function matchCustomer(string $channel, string $externalId, ?string $phone): ?Customer
    {
        if ($phone && ($c = Customer::where('phone', $phone)->first())) {
            return $c;
        }
        if ($channel === 'line') {
            return Customer::whereRaw('lower(line_id) = ?', [Str::lower(ltrim($externalId, '@'))])->first();
        }

        return null;
    }

    public function receive(string $channel, string $externalId, string $name, string $text, ?string $phone = null): OmniMessage
    {
        $phone = self::digits($phone);

        $m = DB::transaction(function () use ($channel, $externalId, $name, $text, $phone) {
            $c = Conversation::where('channel', $channel)->where('external_id', $externalId)->lockForUpdate()->first();
            if (! $c) {
                $customer = $this->matchCustomer($channel, $externalId, $phone);
                $c = Conversation::create([
                    'channel' => $channel,
                    'external_id' => $externalId,
                    'display_name' => $name,
                    'phone' => $phone ?? $customer?->phone,
                    'customer_id' => $customer?->id,
                    'status' => 'open',
                ]);
            } elseif ($phone && ! $c->phone) {
                $c->phone = $phone;
                $c->customer_id ??= $this->matchCustomer($channel, $externalId, $phone)?->id;
            }

            $m = $c->messages()->create(['direction' => 'in', 'kind' => 'text', 'sender' => 'customer', 'body' => $text, 'delivery' => 'received']);
            $c->fill([
                'unread' => $c->unread + 1,
                'last_message_at' => now(),
                'last_preview' => Str::limit($text, 190),
                'status' => 'open', // a new customer message reopens a closed thread
            ])->save();

            return $m;
        });

        // The AI bot answers after the message is stored (inline with the sync queue).
        $c = Conversation::find($m->conversation_id);
        if ($c && app(AiAgent::class)->shouldAnswer($c)) {
            AiReplyJob::dispatch($c->id);
        }

        return $m;
    }

    /** A message from the AI bot (sent through the channel like a staff reply). */
    public function botReply(Conversation $c, string $text, ?int $bookingId = null): OmniMessage
    {
        $result = $this->gateway($c->channel)->send($c, $text);
        $m = $c->messages()->create([
            'direction' => 'out',
            'kind' => 'text',
            'sender' => 'bot',
            'body' => $text,
            'booking_id' => $bookingId,
            'delivery' => $result['delivery'],
            'error' => $result['error'] ?? null,
        ]);
        $c->update(['last_message_at' => now(), 'last_preview' => Str::limit('🤖 '.$text, 190)]);

        return $m;
    }

    /** Staff message (or a call note on phone conversations). */
    public function reply(Conversation $c, string $text, ?int $userId, string $kind = 'text'): OmniMessage
    {
        $isNote = $kind === 'note' || $c->channel === 'phone';
        $result = $isNote ? ['delivery' => 'logged'] : $this->gateway($c->channel)->send($c, $text);

        $m = $c->messages()->create([
            'direction' => 'out',
            'kind' => $isNote ? 'note' : $kind,
            'sender' => $userId ? 'staff' : 'system',
            'body' => $text,
            'user_id' => $userId,
            'delivery' => $result['delivery'],
            'error' => $result['error'] ?? null,
        ]);
        if (! $isNote || $c->channel === 'phone') {
            $c->update(['last_message_at' => now(), 'last_preview' => Str::limit(($isNote ? '📝 ' : 'คุณ: ').$text, 190)]);
        }
        // A person took over: the bot stays quiet in this chat until staff turn it back on.
        if ($userId && ! $isNote && $c->bot_enabled) {
            $c->update(['bot_enabled' => false, 'bot_paused_reason' => 'เจ้าหน้าที่ตอบแชทเอง']);
        }

        return $m;
    }

    /** Conversation to notify a booking's customer on: the booking's thread, their latest chat, else SMS. */
    public function conversationFor(Booking $b): ?Conversation
    {
        $channels = Setting::get('omni_channels');
        $on = fn (string $ch) => ($channels[$ch]['enabled'] ?? true) && $ch !== 'phone';

        // Threads of this booking or customer, the one the customer last wrote in first.
        $c = Conversation::where(fn ($w) => $w->where('booking_id', $b->id)
            ->when($b->conversation_id, fn ($w) => $w->orWhere('id', $b->conversation_id))
            ->when($b->customer_id, fn ($w) => $w->orWhere('customer_id', $b->customer_id)))
            ->addSelect(['last_inbound_at' => OmniMessage::selectRaw('max(created_at)')->whereColumn('conversation_id', 'conversations.id')->where('direction', 'in')])
            ->orderByRaw('last_inbound_at desc nulls last')->orderByRaw('last_message_at desc nulls last')
            ->get()->first(fn ($c) => $on($c->channel));
        if ($c || ! $on('sms') || ! ($phone = self::digits($b->phone))) {
            return $c;
        }

        return Conversation::firstOrCreate(
            ['channel' => 'sms', 'external_id' => $phone],
            ['display_name' => $b->customer_name, 'phone' => $phone, 'customer_id' => $b->customer_id, 'status' => 'closed'],
        );
    }

    public function notify(Booking $b, string $event, array $extra = []): ?OmniMessage
    {
        $cfg = Setting::get('omni_notify')[$event] ?? null;
        if (! $cfg || ! ($cfg['enabled'] ?? false) || trim($cfg['template'] ?? '') === '') {
            return null;
        }
        if (in_array($event, self::ONCE, true) && OmniMessage::where('booking_id', $b->id)->where('event', $event)->exists()) {
            return null;
        }
        $c = $this->conversationFor($b);
        if (! $c) {
            return null;
        }

        $text = $this->render($cfg['template'], $b, $extra);
        $result = $this->gateway($c->channel)->send($c, $text);
        $m = $c->messages()->create([
            'direction' => 'out',
            'kind' => 'notification',
            'sender' => 'system',
            'body' => $text,
            'booking_id' => $b->id,
            'event' => $event,
            'delivery' => $result['delivery'],
            'error' => $result['error'] ?? null,
        ]);
        $c->update(['last_message_at' => now(), 'last_preview' => Str::limit('🔔 '.$text, 190), 'booking_id' => $c->booking_id ?? $b->id]);

        return $m;
    }

    public static function siteUrl(string $path = ''): string
    {
        $base = trim(explode(',', (string) config('services.frontend_url'))[0]);

        return rtrim($base, '/').$path;
    }

    /** The booking form as linked from a chat channel: the booking number then starts with that channel's letters. */
    public static function bookingFormUrl(string $channel): string
    {
        return self::siteUrl("/booking?ch={$channel}");
    }

    public function render(string $template, Booking $b, array $extra = []): string
    {
        $b->loadMissing('vehicle');
        // The driver may have changed since the relation was loaded (e.g. just assigned).
        if (! $b->relationLoaded('driver') || $b->driver?->id !== $b->driver_id) {
            $b->load('driver');
        }
        $baht = fn (int $n) => number_format($n).' บาท';
        $vars = [
            'name' => $b->customer_name,
            'code' => $b->code,
            'vehicle' => trim(($b->vehicle?->brand ?? '').' '.($b->vehicle?->model ?? '')),
            'pickup_at' => $b->pickup_at?->copy()->timezone(config('app.timezone'))->locale('th')->translatedFormat('j M H:i').' น.',
            'pickup' => $b->pickup_address,
            'dropoff' => $b->dropoff_address,
            'total' => $baht($b->total()),
            'paid' => $baht((int) $b->paid_amount),
            'outstanding' => $baht($b->outstandingAmount()),
            'driver' => $b->driver?->nickname ? "{$b->driver->name} ({$b->driver->nickname})" : ($b->driver?->name ?? '-'),
            'driver_phone' => $b->driver?->phone ?? '-',
            'plate' => $b->driver?->plate_no ?? '-',
            'reason' => $b->cancel_reason ?: '-',
            'link' => self::siteUrl($b->customerPath()),
        ] + $extra;

        return preg_replace_callback('/\{(\w+)\}/', fn ($m) => array_key_exists($m[1], $vars) ? (string) $vars[$m[1]] : $m[0], $template);
    }

    /** Maps a booking change to a notification event (called from the Booking model). */
    public function onBookingSaved(Booking $b, bool $created): void
    {
        if ($created) {
            $this->notify($b, 'booking_created');

            return;
        }
        if ($b->wasChanged('paid_amount') && $b->paid_amount > (int) $b->getOriginal('paid_amount')) {
            $this->notify($b, 'payment_received');
        }
        if ($b->wasChanged('price_status') && $b->price_status === 'confirmed') {
            $this->notify($b, 'price_confirmed');
        }
        if ($b->wasChanged('status')) {
            match ($b->status) {
                Booking::STATUS_CONFIRMED => $this->notify($b, 'booking_confirmed'),
                Booking::STATUS_CANCELLED => $this->notify($b, 'booking_cancelled'),
                default => null,
            };
        }
        if (($b->wasChanged('driver_response') || $b->wasChanged('driver_id')) && $b->driver_response === 'accepted' && $b->driver_id) {
            $this->notify($b, 'driver_assigned');
        }
        if ($b->wasChanged('trip_status')) {
            match ($b->trip_status) {
                'started' => $this->notify($b, 'driver_on_way'),
                'arrived' => $this->notify($b, 'driver_arrived'),
                'dropped_off' => $this->notify($b, 'trip_completed'),
                default => null,
            };
        }
    }
}
