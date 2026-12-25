<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\Conversation;
use App\Models\Customer;
use App\Models\OmniMessage;
use App\Models\Setting;
use App\Models\Ticket;
use App\Models\User;
use App\Services\Ai\AiAgent;
use App\Services\Ai\ChatResponder;
use App\Services\Omnichannel;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Back office Omnichannel: unified inbox, notifications log and channel settings. */
class OmniController extends Controller
{
    public function __construct(private Omnichannel $omni) {}

    private function channelsInfo(): array
    {
        $cfg = Setting::get('omni_channels');

        return collect(Conversation::CHANNELS)->map(fn ($ch) => [
            'key' => $ch,
            'label' => Conversation::CHANNEL_LABELS[$ch],
            'enabled' => (bool) ($cfg[$ch]['enabled'] ?? true),
            'live' => $this->omni->isLive($ch),
            // For the channel's own menu, page button or posts. Nobody clicks a link on the phone.
            'prefix' => Booking::CHANNEL_PREFIXES[$ch],
            'booking_url' => $ch === 'phone' ? null : Omnichannel::bookingFormUrl($ch),
        ])->all();
    }

    /** Unread badge for the menu. */
    public function summary()
    {
        return response()->json([
            'unread' => (int) Conversation::where('status', '!=', 'closed')->sum('unread'),
            'open' => Conversation::where('status', 'open')->count(),
            'tickets' => Ticket::where('status', '!=', 'done')->count(),
        ]);
    }

    public function index(Request $request)
    {
        $q = Conversation::with('customer', 'booking:id,code', 'assignee:id,name');
        if ($ch = $request->query('channel')) {
            $q->where('channel', $ch);
        }
        $status = $request->query('status', 'active');
        match ($status) {
            'active' => $q->where('status', '!=', 'closed'),
            'all' => null,
            default => $q->where('status', $status),
        };
        if ($request->boolean('mine')) {
            $q->where('assigned_to', $request->user()->id);
        }
        if ($request->boolean('unread')) {
            $q->where('unread', '>', 0);
        }
        if ($s = trim((string) $request->query('q'))) {
            $digits = preg_match('/^[\d\s+()-]+$/', $s) ? preg_replace('/\D/', '', $s) : ''; // only when it looks like a phone number
            $q->where(fn ($w) => $w->where('display_name', 'ilike', "%$s%")->orWhere('last_preview', 'ilike', "%$s%")
                ->when($digits !== '', fn ($w) => $w->orWhere('phone', 'like', "%$digits%"))
                ->orWhereHas('booking', fn ($b) => $b->where('code', 'ilike', "%$s%")));
        }
        $page = $q->orderByRaw('last_message_at desc nulls last')->orderByDesc('id')->paginate(30);

        $base = Conversation::query();
        return response()->json([
            'data' => collect($page->items())->map->toAdminArray(),
            'meta' => ['page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
            'counts' => [
                'open' => (clone $base)->where('status', 'open')->count(),
                'pending' => (clone $base)->where('status', 'pending')->count(),
                'closed' => (clone $base)->where('status', 'closed')->count(),
                'mine' => (clone $base)->where('status', '!=', 'closed')->where('assigned_to', $request->user()->id)->count(),
                'unread' => (int) (clone $base)->where('status', '!=', 'closed')->sum('unread'),
                'by_channel' => (clone $base)->where('status', '!=', 'closed')->selectRaw('channel, count(*) as n')->groupBy('channel')->pluck('n', 'channel'),
            ],
            'channels' => $this->channelsInfo(),
        ]);
    }

    public function show(Request $request, Conversation $conversation)
    {
        if ($conversation->unread > 0 && $request->user()->can('omni.reply')) {
            $conversation->update(['unread' => 0]);
        }
        $conversation->load('customer', 'booking:id,code', 'assignee:id,name');
        $messages = $conversation->messages()->with('user:id,name', 'booking:id,code')->latest('id')->limit(300)->get()->reverse()->values();

        $bookings = collect();
        if ($conversation->customer_id) {
            $bookings = Booking::with('vehicle:id,brand,model,slug', 'driver:id,name')->where('customer_id', $conversation->customer_id)
                ->latest('pickup_at')->limit(8)->get();
        } else {
            // Not linked to a customer yet: the bookings made in this chat.
            $bookings = Booking::with('vehicle:id,brand,model,slug', 'driver:id,name')
                ->where(fn ($q) => $q->where('conversation_id', $conversation->id)->when($conversation->booking_id, fn ($w, $id) => $w->orWhere('id', $id)))
                ->latest('pickup_at')->limit(8)->get();
        }

        return response()->json([
            'conversation' => $conversation->toAdminArray(),
            'messages' => $messages->map->toAdminArray(),
            'bookings' => $bookings->map(fn (Booking $b) => [
                'code' => $b->code,
                'status' => $b->status,
                'status_label' => Booking::STATUS_LABELS[$b->status] ?? $b->status,
                'pickup_at' => $b->pickup_at?->toIso8601String(),
                'vehicle' => trim(($b->vehicle?->brand ?? '').' '.($b->vehicle?->model ?? '')),
                'total' => $b->total(),
                'outstanding' => $b->outstandingAmount(),
                'driver' => $b->driver?->name,
            ]),
            'live' => $this->omni->isLive($conversation->channel),
            'ai_active' => app(AiAgent::class)->isActive(),
        ]);
    }

    public function reply(Request $request, Conversation $conversation)
    {
        $data = $request->validate([
            'body' => ['required', 'string', 'max:2000'],
            'note' => ['boolean'],
        ]);
        $enabled = Setting::get('omni_channels')[$conversation->channel]['enabled'] ?? true;
        if (! $enabled && ! ($data['note'] ?? false)) {
            return response()->json(['message' => 'ช่องทางนี้ปิดใช้งานอยู่ เปิดได้ที่ ตั้งค่า Omnichannel'], 422);
        }
        $m = $this->omni->reply($conversation, trim($data['body']), $request->user()->id, ($data['note'] ?? false) ? 'note' : 'text');
        if ($conversation->status === 'closed') {
            $conversation->update(['status' => 'open']);
        }
        if (! $conversation->assigned_to) {
            $conversation->update(['assigned_to' => $request->user()->id]);
        }

        return response()->json(['message' => $m->load('user:id,name')->toAdminArray()], 201);
    }

    /** Sends the booking status / payment page link of one of the customer's bookings. */
    public function sendLink(Request $request, Conversation $conversation)
    {
        $data = $request->validate([
            'type' => ['required', Rule::in(['booking_form', 'payment'])],
            'code' => ['required_if:type,payment', 'nullable', 'string', 'exists:bookings,code'],
        ]);
        if ($data['type'] === 'booking_form') {
            $text = 'จองรถตู้ออนไลน์ได้ที่ '.Omnichannel::bookingFormUrl($conversation->channel).' ระบบคำนวณราคาให้อัตโนมัติค่ะ';
        } else {
            $b = Booking::where('code', $data['code'])->firstOrFail();
            if (! in_array($b->status, Booking::ACTIVE_STATUSES, true)) {
                return response()->json(['message' => 'การจองนี้ไม่ได้อยู่ในสถานะที่ชำระเงินได้'], 422);
            }
            $text = $this->omni->render('การจอง {code} ยอดรวม {total} ชำระแล้ว {paid} คงเหลือ {outstanding} ชำระเงินได้ที่ {link}', $b);
            $conversation->booking_id ??= $b->id;
            $conversation->customer_id ??= $b->customer_id;
            $conversation->save();
        }
        $m = $this->omni->reply($conversation, $text, $request->user()->id);

        return response()->json(['message' => $m->load('user:id,name')->toAdminArray()], 201);
    }

    public function update(Request $request, Conversation $conversation)
    {
        $data = $request->validate([
            'status' => ['sometimes', Rule::in(Conversation::STATUSES)],
            'assigned_to' => ['sometimes', 'nullable', 'integer', 'exists:users,id'],
            'customer_id' => ['sometimes', 'nullable', 'integer', 'exists:customers,id'],
            'booking_code' => ['sometimes', 'nullable', 'string', 'exists:bookings,code'],
            'display_name' => ['sometimes', 'string', 'max:120'],
            'bot_enabled' => ['sometimes', 'boolean'],
        ]);
        if (array_key_exists('bot_enabled', $data)) {
            $data['bot_paused_reason'] = $data['bot_enabled'] ? null : 'เจ้าหน้าที่ปิดบอทในแชทนี้';
        }
        if (array_key_exists('booking_code', $data)) {
            $b = $data['booking_code'] ? Booking::where('code', $data['booking_code'])->first() : null;
            $data['booking_id'] = $b?->id;
            if ($b && ! array_key_exists('customer_id', $data) && ! $conversation->customer_id) {
                $data['customer_id'] = $b->customer_id;
            }
            unset($data['booking_code']);
        }
        $conversation->update($data);
        ActivityLog::record('omni.conversation_updated', $conversation, "อัปเดตแชท {$conversation->display_name} (".Conversation::CHANNEL_LABELS[$conversation->channel].')', array_keys($data));

        return $this->show($request, $conversation->fresh());
    }

    /** Creates a customer from the chat and links it. */
    public function createCustomer(Request $request, Conversation $conversation)
    {
        $request->merge(['phone' => Omnichannel::digits($request->input('phone'))]);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['required', 'string', 'regex:/^(0\d{8,9}|\+\d{8,15})$/'],
        ]);
        $customer = Customer::firstOrCreate(['phone' => $data['phone']], ['name' => $data['name'], 'tags' => [], 'line_id' => $conversation->channel === 'line' ? $conversation->external_id : null]);
        $conversation->update(['customer_id' => $customer->id, 'phone' => $conversation->phone ?? $customer->phone]);
        ActivityLog::record('omni.customer_linked', $conversation, "ผูกแชท {$conversation->display_name} กับลูกค้า {$customer->name}");

        return $this->show($request, $conversation->fresh());
    }

    /** Starts an SMS thread or logs a phone call with a customer. */
    public function start(Request $request)
    {
        $request->merge(['phone' => Omnichannel::digits($request->input('phone'))]);
        $data = $request->validate([
            'channel' => ['required', Rule::in(['sms', 'phone'])],
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['required', 'string', 'regex:/^(0\d{8,9}|\+\d{8,15})$/'],
        ]);
        $customer = Customer::where('phone', $data['phone'])->first();
        $c = Conversation::firstOrCreate(
            ['channel' => $data['channel'], 'external_id' => $data['phone']],
            ['display_name' => $customer?->name ?? $data['name'], 'phone' => $data['phone'], 'customer_id' => $customer?->id, 'status' => 'open', 'assigned_to' => $request->user()->id, 'last_message_at' => now()],
        );
        if ($c->status === 'closed') {
            $c->update(['status' => 'open']);
        }

        return response()->json(['conversation' => $c->load('customer', 'booking:id,code', 'assignee:id,name')->toAdminArray()], 201);
    }

    /** Staff who can answer chats (assignment dropdown). */
    public function agents()
    {
        $users = User::with('role')->where('is_active', true)->orderBy('name')->get()
            ->filter(fn (User $u) => $u->can('omni.reply'))
            ->map(fn (User $u) => ['id' => $u->id, 'name' => $u->name])->values();

        return response()->json(['data' => $users]);
    }

    /** Customer search for linking a chat. */
    public function customers(Request $request)
    {
        $s = trim((string) $request->query('q'));
        $digits = preg_match('/^[\d\s+()-]+$/', $s) ? preg_replace('/\D/', '', $s) : '';
        $list = Customer::query()
            ->when($s !== '', fn ($q) => $q->where(fn ($w) => $w->where('name', 'ilike', "%$s%")->when($digits !== '', fn ($w) => $w->orWhere('phone', 'like', "%$digits%"))))
            ->latest()->limit(10)->get(['id', 'name', 'phone', 'tier']);

        return response()->json(['data' => $list]);
    }

    /** Every automatic customer notification, newest first. */
    public function notifications(Request $request)
    {
        $q = OmniMessage::with('conversation', 'booking:id,code')->where('kind', 'notification');
        if ($e = $request->query('event')) {
            $q->where('event', $e);
        }
        if ($s = trim((string) $request->query('q'))) {
            $q->whereHas('booking', fn ($b) => $b->where('code', 'ilike', "%$s%"));
        }
        $page = $q->latest('id')->paginate(30);

        return response()->json([
            'data' => collect($page->items())->map(fn (OmniMessage $m) => $m->toAdminArray() + [
                'conversation_id' => $m->conversation_id,
                'channel' => $m->conversation?->channel,
                'channel_label' => Conversation::CHANNEL_LABELS[$m->conversation?->channel] ?? null,
                'to' => $m->conversation?->display_name,
            ]),
            'meta' => ['page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
            'events' => OmniMessage::EVENT_LABELS,
        ]);
    }

    public function settings()
    {
        return response()->json([
            'channels' => $this->channelsInfo(),
            'notify' => collect(OmniMessage::EVENT_LABELS)->map(fn ($label, $key) => ['key' => $key, 'label' => $label] + (Setting::get('omni_notify')[$key] ?? ['enabled' => false, 'template' => '']))->values(),
            'quick_replies' => Setting::get('omni_quick_replies')['items'] ?? [],
            'placeholders' => ['name', 'code', 'vehicle', 'pickup_at', 'pickup', 'dropoff', 'total', 'paid', 'outstanding', 'driver', 'driver_phone', 'plate', 'reason', 'link'],
        ]);
    }

    public function updateSettings(Request $request)
    {
        $data = $request->validate([
            'channels' => ['sometimes', 'array'],
            'channels.*' => ['boolean'],
            'notify' => ['sometimes', 'array'],
            'notify.*.enabled' => ['required', 'boolean'],
            'notify.*.template' => ['nullable', 'string', 'max:600'],
            'quick_replies' => ['sometimes', 'array', 'max:30'],
            'quick_replies.*.label' => ['required', 'string', 'max:40'],
            'quick_replies.*.text' => ['required', 'string', 'max:1000'],
        ]);
        $uid = $request->user()->id;
        if (isset($data['channels'])) {
            $cur = Setting::get('omni_channels');
            foreach (array_intersect_key($data['channels'], array_flip(Conversation::CHANNELS)) as $ch => $on) {
                $cur[$ch] = ['enabled' => (bool) $on];
            }
            Setting::put('omni_channels', $cur, $uid);
        }
        if (isset($data['notify'])) {
            $cur = Setting::get('omni_notify');
            foreach (array_intersect_key($data['notify'], OmniMessage::EVENT_LABELS) as $ev => $v) {
                $cur[$ev] = ['enabled' => (bool) $v['enabled'], 'template' => trim((string) ($v['template'] ?? ''))];
            }
            Setting::put('omni_notify', $cur, $uid);
        }
        if (isset($data['quick_replies'])) {
            Setting::put('omni_quick_replies', ['items' => array_values($data['quick_replies'])], $uid);
        }
        ActivityLog::record('omni.settings_updated', null, 'แก้ไขตั้งค่า Omnichannel', array_keys($data));

        return $this->settings();
    }

    /** Test tool while channels are not connected: pretend a customer sent a message. */
    /** AI chatbot settings + whether it can run (API key present). */
    public function aiSettings()
    {
        return response()->json($this->aiPayload());
    }

    public function updateAiSettings(Request $request)
    {
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'bot_name' => ['required', 'string', 'max:40'],
            'knowledge' => ['nullable', 'string', 'max:4000'],
        ]);
        Setting::put('omni_ai', ['enabled' => $data['enabled'], 'bot_name' => trim($data['bot_name']), 'knowledge' => trim((string) ($data['knowledge'] ?? ''))], $request->user()->id);
        ActivityLog::record('omni.ai_settings_updated', null, ($data['enabled'] ? 'เปิด' : 'ปิด').' AI Chatbot และแก้ไขการตั้งค่า');

        return response()->json($this->aiPayload());
    }

    private function aiPayload(): array
    {
        $s = AiAgent::settings();

        return [
            'enabled' => (bool) ($s['enabled'] ?? false),
            'bot_name' => $s['bot_name'] ?? '',
            'knowledge' => $s['knowledge'] ?? '',
            'configured' => app(ChatResponder::class)->isAvailable(),
            'model' => config('services.anthropic.model'),
            'active' => app(AiAgent::class)->isActive(),
        ];
    }

    public function tickets(Request $request)
    {
        $status = $request->query('status', 'active');
        $q = Ticket::with('booking', 'conversation', 'assignee:id,name')->latest('id');
        match ($status) {
            'active' => $q->where('status', '!=', 'done'),
            'all' => null,
            default => $q->where('status', $status),
        };
        if ($type = $request->query('type')) {
            $q->where('type', $type);
        }
        $rows = $q->limit(200)->get();

        return response()->json([
            'tickets' => $rows->map->toAdminArray()->values(),
            'counts' => Ticket::selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status'),
        ]);
    }

    public function updateTicket(Request $request, Ticket $ticket)
    {
        $data = $request->validate([
            'status' => ['sometimes', Rule::in(Ticket::STATUSES)],
            'assigned_to' => ['sometimes', 'nullable', 'integer', 'exists:users,id'],
        ]);
        if (($data['status'] ?? null) === 'in_progress' && ! $ticket->assigned_to && ! array_key_exists('assigned_to', $data)) {
            $data['assigned_to'] = $request->user()->id; // "รับงาน"
        }
        if (isset($data['status'])) {
            $data['closed_at'] = $data['status'] === 'done' ? now() : null;
        }
        $ticket->update($data);
        ActivityLog::record('omni.ticket_updated', $ticket, "อัปเดต Ticket #{$ticket->id} ({$ticket->title})", array_keys($data));

        return response()->json(['ticket' => $ticket->fresh(['booking', 'conversation', 'assignee:id,name'])->toAdminArray()]);
    }

    public function simulate(Request $request)
    {
        $data = $request->validate([
            'channel' => ['required', Rule::in(array_diff(Conversation::CHANNELS, ['phone']))],
            'name' => ['required', 'string', 'max:120'],
            'external_id' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:20'],
            'text' => ['required', 'string', 'max:2000'],
        ]);
        $phone = Omnichannel::digits($data['phone'] ?? null);
        $external = trim((string) ($data['external_id'] ?? '')) ?: ($data['channel'] === 'sms' && $phone ? $phone : 'sim-'.substr(md5($data['channel'].$data['name']), 0, 10));
        $m = $this->omni->receive($data['channel'], $external, $data['name'], $data['text'], $phone);
        ActivityLog::record('omni.simulated', $m->conversation, "จำลองข้อความเข้า {$data['name']} (".Conversation::CHANNEL_LABELS[$data['channel']].')');

        return response()->json(['conversation_id' => $m->conversation_id], 201);
    }
}
