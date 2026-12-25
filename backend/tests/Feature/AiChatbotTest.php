<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Conversation;
use App\Models\Customer;
use App\Models\OmniMessage;
use App\Models\Payment;
use App\Models\Role;
use App\Models\Ticket;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\Ai\ChatResponder;
use App\Services\Ai\FakeResponder;
use App\Services\Omnichannel;
use App\Services\PaymentSettlement;
use App\Services\PricingService;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VehicleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class AiChatbotTest extends TestCase
{
    use RefreshDatabase;

    private const PW = 'Correct-Horse-2026';

    private FakeResponder $ai;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleSeeder::class, RoleSeeder::class]);
        $this->ai = new FakeResponder;
        $this->app->instance(ChatResponder::class, $this->ai);
    }

    private function login(string $role): string
    {
        $u = User::create(['name' => "T $role", 'email' => "$role@test.local", 'password' => self::PW, 'role_id' => Role::where('key', $role)->value('id')]);
        $res = $this->postJson('/api/admin/auth/login', ['email' => $u->email, 'password' => self::PW])->assertOk();

        return collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === config('rbac.cookie'))->getValue();
    }

    private function as(string $token)
    {
        return $this->withCredentials()->withUnencryptedCookie(config('rbac.cookie'), $token)->withHeader('X-Requested-With', 'XMLHttpRequest');
    }

    private function customerSays(string $text, string $who = 'u-1', string $name = 'คุณลูกค้า'): Conversation
    {
        $m = app(Omnichannel::class)->receive('line', $who, $name, $text);

        return Conversation::find($m->conversation_id);
    }

    private function trip(array $extra = []): array
    {
        return [
            'vehicle' => 'toyota-alphard-40',
            'service_type' => 'airport',
            'rental_type' => 'transfer',
            'pickup_at' => now()->addDays(3)->setTime(9, 0)->format('Y-m-d H:i'),
            'return_at' => null,
            'passengers' => 3,
            'pickup_map_url' => null,
            'dropoff_map_url' => null,
            ...$extra,
        ];
    }

    private function bookingInput(array $extra = []): array
    {
        return $this->trip([
            'customer_name' => 'สมชาย ใจดี',
            'phone' => '081-234-5678',
            'pickup_address' => 'สุขุมวิท 24',
            'dropoff_address' => 'สนามบินสุวรรณภูมิ',
            'note' => null,
            ...$extra,
        ]);
    }

    private function botMessages(Conversation $c)
    {
        return $c->messages()->where('sender', 'bot')->orderBy('id')->pluck('body');
    }

    public function test_bot_answers_a_general_question_and_marks_it_as_bot(): void
    {
        $this->ai->say('สวัสดีค่ะ มีรถ 4 รุ่นให้เลือกค่ะ');
        $c = $this->customerSays('มีรถรุ่นไหนบ้างคะ');

        $this->assertSame(['สวัสดีค่ะ มีรถ 4 รุ่นให้เลือกค่ะ'], $this->botMessages($c)->all());
        $msg = $c->messages()->where('sender', 'bot')->first();
        $this->assertSame('out', $msg->direction);
        $this->assertSame('bot', $msg->toAdminArray()['sender']);

        // The model saw the customer's text as the last user turn, with the system context first.
        $sent = $this->ai->calls[0];
        $this->assertSame('user', end($sent)['role']);
        $this->assertStringContainsString('มีรถรุ่นไหนบ้างคะ', end($sent)['content'][1]['text']);
        $this->assertStringContainsString('ข้อมูลระบบ', end($sent)['content'][0]['text']);
    }

    public function test_quote_comes_from_the_pricing_service(): void
    {
        $this->ai->callTool('get_quote', $this->trip())->say('ราคาประเมิน 4,100 บาทค่ะ');
        $this->customerSays('ไปสุวรรณภูมิ 3 คน ราคาเท่าไหร่');

        $quote = $this->ai->lastToolResults()[0]['quotes'][0];
        $v = Vehicle::where('slug', 'toyota-alphard-40')->first();
        $expected = app(PricingService::class)->estimate($v, 'transfer', 'airport', Carbon::parse($this->trip()['pickup_at']), null, null, null);
        $this->assertSame($expected['total'], $quote['total']);
        $this->assertSame('toyota-alphard-40', $quote['vehicle']);
    }

    public function test_bot_creates_a_chat_booking_and_the_payment_link_goes_to_this_chat(): void
    {
        $this->ai->callTool('create_booking', $this->bookingInput())->say('จองให้เรียบร้อยค่ะ');
        $c = $this->customerSays('ยืนยันจองค่ะ');

        $b = Booking::where('conversation_id', $c->id)->firstOrFail();
        $this->assertSame('chat', $b->source);
        $this->assertStringStartsWith('APLN', $b->code); // a LINE chat
        $this->assertSame(Booking::STATUS_PENDING_PAYMENT, $b->status);
        $this->assertSame('0812345678', $b->phone);
        $this->assertSame($b->id, $c->fresh()->booking_id);

        // booking_created notification (with the payment link) landed in this LINE chat, not SMS.
        $n = OmniMessage::where('booking_id', $b->id)->where('event', 'booking_created')->firstOrFail();
        $this->assertSame($c->id, $n->conversation_id);
        $this->assertStringContainsString('/booking/'.$b->code, $n->body);

        $result = $this->ai->lastToolResults()[0];
        $this->assertSame($b->code, $result['booking_code']);
        $this->assertTrue($result['payment_link_sent']);
    }

    public function test_paying_a_chat_booking_opens_exactly_one_ticket(): void
    {
        $this->ai->callTool('create_booking', $this->bookingInput())->say('จองแล้วค่ะ');
        $c = $this->customerSays('จองเลยค่ะ');
        $b = Booking::where('conversation_id', $c->id)->firstOrFail();

        $pay = $b->payments()->create(['provider' => 'beam', 'method' => 'qr_promptpay', 'plan' => 'deposit', 'amount_satang' => $b->depositAmount() * 100, 'reference_id' => $b->code.'-T1', 'status' => Payment::STATUS_PENDING]);
        $settle = app(PaymentSettlement::class);
        $settle->markPaid($pay, ['test' => true], 'ch_1');
        $settle->markPaid($pay->fresh(), ['test' => true], 'ch_1'); // duplicate webhook

        $tickets = Ticket::where('booking_id', $b->id)->get();
        $this->assertCount(1, $tickets);
        $this->assertSame('new_order', $tickets[0]->type);
        $this->assertSame($c->id, $tickets[0]->conversation_id);
        $this->assertSame(Booking::STATUS_DEPOSIT_PAID, $b->fresh()->status);

        // A web booking does not open a ticket.
        $web = Booking::create([...$b->only(['vehicle_id', 'customer_id', 'customer_name', 'phone', 'service_type', 'rental_type', 'pickup_address', 'dropoff_address', 'pickup_at', 'passengers', 'estimated_price', 'price_breakdown']), 'status' => Booking::STATUS_PENDING_PAYMENT, 'source' => 'web']);
        $p2 = $web->payments()->create(['provider' => 'beam', 'method' => 'card', 'plan' => 'full', 'amount_satang' => $web->total() * 100, 'reference_id' => $web->code.'-T2', 'status' => Payment::STATUS_PENDING]);
        $settle->markPaid($p2, [], 'ch_2');
        $this->assertSame(0, Ticket::where('booking_id', $web->id)->count());
    }

    public function test_discount_request_hands_off_and_the_bot_stays_quiet(): void
    {
        $this->ai->callTool('handoff_to_staff', ['reason' => 'ลูกค้าขอส่วนลด 20%']);
        $c = $this->customerSays('ขอลด 20% ได้ไหม');

        $c->refresh();
        $this->assertFalse($c->bot_enabled);
        $this->assertSame('ลูกค้าขอส่วนลด 20%', $c->bot_paused_reason);
        $t = Ticket::where('conversation_id', $c->id)->firstOrFail();
        $this->assertSame('handoff', $t->type);
        $this->assertStringContainsString('เจ้าหน้าที่', $this->botMessages($c)->last());

        // Next customer message: the bot does not answer.
        $calls = count($this->ai->calls);
        $this->customerSays('ว่าไงคะ');
        $this->assertCount($calls, $this->ai->calls);
    }

    public function test_staff_reply_pauses_the_bot_and_staff_can_turn_it_back_on(): void
    {
        $manager = $this->login('manager');
        $this->ai->say('สวัสดีค่ะ');
        $c = $this->customerSays('สวัสดี');

        $this->as($manager)->postJson("/api/admin/omni/conversations/{$c->id}/messages", ['body' => 'แอดมินดูแลเองนะคะ'])->assertCreated();
        $this->assertFalse($c->fresh()->bot_enabled);
        $calls = count($this->ai->calls);
        $this->customerSays('ขอบคุณค่ะ');
        $this->assertCount($calls, $this->ai->calls);

        $this->as($manager)->putJson("/api/admin/omni/conversations/{$c->id}", ['bot_enabled' => true])
            ->assertOk()->assertJsonPath('conversation.bot_enabled', true);
    }

    public function test_without_an_api_key_the_bot_is_off_and_the_inbox_still_works(): void
    {
        $this->ai->available = false;
        $manager = $this->login('manager');

        $id = $this->as($manager)->postJson('/api/admin/omni/simulate', ['channel' => 'line', 'name' => 'A', 'text' => 'สวัสดี'])->assertCreated()->json('conversation_id');
        $this->assertSame([], $this->ai->calls);
        $this->assertSame(1, Conversation::find($id)->messages()->count());

        $this->as($manager)->getJson('/api/admin/omni/ai-settings')->assertOk()
            ->assertJsonPath('configured', false)->assertJsonPath('active', false);
    }

    public function test_bot_cannot_see_other_customers_bookings_or_set_prices(): void
    {
        $other = Customer::create(['name' => 'คนอื่น', 'phone' => '0899999999', 'tags' => []]);
        $theirs = Booking::create([
            'vehicle_id' => Vehicle::where('slug', 'toyota-alphard-40')->value('id'), 'customer_id' => $other->id,
            'customer_name' => $other->name, 'phone' => $other->phone, 'service_type' => 'airport', 'rental_type' => 'transfer',
            'pickup_address' => 'A', 'dropoff_address' => 'B', 'pickup_at' => now()->addDay(), 'passengers' => 2,
            'estimated_price' => 4100, 'price_breakdown' => [], 'status' => Booking::STATUS_PENDING_PAYMENT,
        ]);

        $this->ai->callTool('lookup_booking', ['booking_code' => $theirs->code])
            ->callTool('send_booking_link', ['type' => 'payment', 'booking_code' => $theirs->code])
            ->callTool('create_booking', $this->bookingInput(['estimated_price' => 1, 'total' => 1]))
            ->say('ok');
        $c = $this->customerSays('ขอดูการจอง '.$theirs->code);

        // lookup: nothing found for this customer
        $first = json_decode($this->ai->calls[1][count($this->ai->calls[1]) - 1]['content'][0]['content'], true);
        $this->assertSame([], $first['bookings']);
        // payment link for someone else's booking: refused, nothing sent
        $second = $this->ai->calls[2][count($this->ai->calls[2]) - 1]['content'][0];
        $this->assertTrue($second['isError']);
        $this->assertSame(0, OmniMessage::where('conversation_id', $c->id)->where('booking_id', $theirs->id)->count());
        // extra price fields are ignored: the booking is priced by the system
        $mine = Booking::where('conversation_id', $c->id)->firstOrFail();
        $this->assertGreaterThan(1, $mine->estimated_price);
    }

    public function test_a_message_sent_while_the_bot_is_answering_also_gets_an_answer(): void
    {
        $this->ai->say('ตอบข้อแรกค่ะ')->say('ตอบข้อสองค่ะ');
        // The second message arrives during the first answer: its own job finds the lock taken.
        $this->ai->beforeTurn = function (int $call) {
            if ($call === 1) {
                app(Omnichannel::class)->receive('line', 'u-1', 'คุณลูกค้า', 'ถามอีกข้อค่ะ');
            }
        };
        $c = $this->customerSays('ข้อแรกค่ะ');

        $this->assertSame(['ตอบข้อแรกค่ะ', 'ตอบข้อสองค่ะ'], $this->botMessages($c)->all());
        $this->assertStringContainsString('ถามอีกข้อค่ะ', end($this->ai->calls[1])['content'][1]['text']);
    }

    public function test_tickets_api_lists_and_updates(): void
    {
        $this->ai->callTool('handoff_to_staff', ['reason' => 'ร้องเรียนคนขับ']);
        $c = $this->customerSays('คนขับมาสาย');
        $t = Ticket::firstOrFail();
        $sales = $this->login('sales');

        $this->as($sales)->getJson('/api/admin/omni/tickets')->assertOk()
            ->assertJsonPath('tickets.0.id', $t->id)->assertJsonPath('tickets.0.conversation.id', $c->id);
        $this->as($sales)->putJson("/api/admin/omni/tickets/{$t->id}", ['status' => 'in_progress'])->assertOk()
            ->assertJsonPath('ticket.status', 'in_progress')->assertJsonPath('ticket.assignee.name', 'T sales');
        $this->as($sales)->putJson("/api/admin/omni/tickets/{$t->id}", ['status' => 'done'])->assertOk();
        $this->assertNotNull($t->fresh()->closed_at);
        $this->as($sales)->getJson('/api/admin/omni/summary')->assertOk()->assertJsonPath('tickets', 0);

        // Accountants have no omni.tickets permission.
        $this->as($this->login('accountant'))->getJson('/api/admin/omni/tickets')->assertForbidden();
    }

    public function test_typing_someone_elses_phone_number_does_not_open_their_bookings(): void
    {
        $victim = Customer::create(['name' => 'เจ้าของเบอร์', 'phone' => '0812345678', 'tags' => []]);
        $trip = [
            'vehicle_id' => Vehicle::where('slug', 'toyota-alphard-40')->value('id'), 'customer_id' => $victim->id,
            'customer_name' => $victim->name, 'phone' => $victim->phone, 'service_type' => 'airport', 'rental_type' => 'transfer',
            'pickup_address' => 'บ้านเจ้าของเบอร์', 'dropoff_address' => 'B', 'pickup_at' => now()->addDay(), 'passengers' => 2,
            'estimated_price' => 4100, 'price_breakdown' => [], 'status' => Booking::STATUS_PENDING_PAYMENT,
        ];
        $theirs = Booking::create($trip);

        // A stranger books in chat with the victim's number, then asks for "my bookings" and for the victim's link.
        $this->ai->callTool('create_booking', $this->bookingInput(['phone' => '0812345678']))->say('จองแล้วค่ะ');
        $c = $this->customerSays('จองเลยค่ะ', 'u-stranger');
        $this->ai->callTool('lookup_booking', ['booking_code' => null])
            ->callTool('send_booking_link', ['type' => 'payment', 'booking_code' => $theirs->code])->say('ok');
        $this->customerSays('ขอดูการจองทั้งหมด', 'u-stranger');

        $mine = Booking::where('conversation_id', $c->id)->firstOrFail();
        $sent = json_encode($this->ai->calls, JSON_UNESCAPED_UNICODE);
        $this->assertStringContainsString($mine->code, $sent);
        $this->assertStringNotContainsString('บ้านเจ้าของเบอร์', $sent);
        // Later messages to the victim do not go to the stranger's chat either.
        $next = Booking::create($trip);
        $this->assertNotSame($c->id, OmniMessage::where('booking_id', $next->id)->where('event', 'booking_created')->value('conversation_id'));
        $this->assertStringNotContainsString($theirs->access_key, $c->messages()->pluck('body')->implode(' '));

        // Staff still see the booking made in this chat.
        $this->as($this->login('sales'))->getJson("/api/admin/omni/conversations/{$c->id}")->assertOk()->assertJsonPath('bookings.0.code', $mine->code);
    }
}
