<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Conversation;
use App\Models\Customer;
use App\Models\Driver;
use App\Models\OmniMessage;
use App\Models\Role;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\JobOffers;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VehicleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OmnichannelTest extends TestCase
{
    use RefreshDatabase;

    private const PW = 'Correct-Horse-2026';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleSeeder::class, RoleSeeder::class]);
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

    private function booking(Customer $c): Booking
    {
        return Booking::create([
            'vehicle_id' => Vehicle::where('slug', 'toyota-alphard-40')->value('id'), 'customer_id' => $c->id,
            'customer_name' => $c->name, 'phone' => $c->phone, 'service_type' => 'airport', 'rental_type' => 'transfer',
            'pickup_address' => 'A', 'dropoff_address' => 'B', 'pickup_at' => now()->addDay()->setTime(9, 0), 'passengers' => 2,
            'estimated_price' => 4100, 'price_breakdown' => [], 'status' => Booking::STATUS_PENDING_PAYMENT,
        ]);
    }

    public function test_incoming_message_matches_customer_and_staff_reply_is_simulated(): void
    {
        $customer = Customer::create(['name' => 'คุณเอ', 'phone' => '0811111111', 'tags' => []]);
        $manager = $this->login('manager');

        $id = $this->as($manager)->postJson('/api/admin/omni/simulate', ['channel' => 'line', 'name' => 'A LINE', 'phone' => '+66811111111', 'text' => 'สวัสดีครับ'])
            ->assertCreated()->json('conversation_id');
        $conv = Conversation::find($id);
        $this->assertSame($customer->id, $conv->customer_id);
        $this->assertSame(1, $conv->unread);

        $this->as($manager)->getJson('/api/admin/omni/conversations?status=active')->assertOk()->assertJsonPath('counts.unread', 1);
        $this->as($manager)->getJson("/api/admin/omni/conversations/$id")->assertOk()->assertJsonPath('conversation.unread', 0);

        $this->as($manager)->postJson("/api/admin/omni/conversations/$id/messages", ['body' => 'ยินดีให้บริการครับ'])
            ->assertCreated()->assertJsonPath('message.delivery', 'simulated');
        $this->assertNotNull($conv->fresh()->assigned_to, 'replying assigns the chat to the replier');
    }

    public function test_booking_events_notify_customer_on_their_channel_or_sms(): void
    {
        $c = Customer::create(['name' => 'คุณบี', 'phone' => '0822222222', 'tags' => []]);
        $b = $this->booking($c);

        // No chat yet → SMS thread to the booking phone.
        $first = OmniMessage::where('booking_id', $b->id)->where('event', 'booking_created')->first();
        $this->assertNotNull($first);
        $this->assertSame('sms', $first->conversation->channel);
        $this->assertStringContainsString($b->code, $first->body);

        // Once the customer chats on LINE, later notifications go there.
        app(\App\Services\Omnichannel::class)->receive('line', 'U123', 'B', 'จะจ่ายยังไงคะ', '0822222222');
        $b->update(['paid_amount' => 1230, 'status' => Booking::STATUS_DEPOSIT_PAID]);
        $paid = OmniMessage::where('booking_id', $b->id)->where('event', 'payment_received')->first();
        $this->assertSame('line', $paid->conversation->channel);

        // Driver accepted → driver details; trip steps → on the way / arrived / done.
        $d = Driver::create(['name' => 'สมชาย', 'phone' => '0899999999', 'plate_no' => '1กข 1234']);
        app(JobOffers::class)->offer($b, $d); // no portal account → accepted at once
        $this->assertStringContainsString('1กข 1234', OmniMessage::where('booking_id', $b->id)->where('event', 'driver_assigned')->value('body'));
        foreach (['started', 'arrived', 'picked_up', 'dropped_off'] as $s) {
            $b->update(['trip_status' => $s]);
        }
        $this->assertEqualsCanonicalizing(
            ['booking_created', 'payment_received', 'driver_assigned', 'driver_on_way', 'driver_arrived', 'trip_completed'],
            OmniMessage::where('booking_id', $b->id)->pluck('event')->all(),
        );

        // One-time events are not repeated.
        $b->update(['trip_status' => 'started']);
        $b->update(['trip_status' => 'arrived']);
        $this->assertSame(1, OmniMessage::where('booking_id', $b->id)->where('event', 'driver_arrived')->count());
    }

    public function test_the_booking_link_sent_in_a_chat_names_the_channel(): void
    {
        $manager = $this->login('manager');
        $id = $this->as($manager)->postJson('/api/admin/omni/simulate', ['channel' => 'facebook', 'name' => 'คุณดี', 'text' => 'สนใจจองรถ'])->assertSuccessful()->json('conversation_id');
        $this->as($manager)->postJson("/api/admin/omni/conversations/$id/link", ['type' => 'booking_form'])->assertCreated();
        $this->assertStringContainsString('/booking?ch=facebook ', OmniMessage::where('conversation_id', $id)->latest('id')->value('body'));

        $channels = collect($this->as($manager)->getJson('/api/admin/omni/settings')->assertOk()->json('channels'))->keyBy('key');
        $this->assertSame('APFB', $channels['facebook']['prefix']);
        $this->assertStringEndsWith('/booking?ch=line', $channels['line']['booking_url']);
        $this->assertNull($channels['phone']['booking_url']);
    }

    public function test_disabled_event_is_not_sent_and_settings_need_permission(): void
    {
        $sales = $this->login('sales');
        $this->as($sales)->putJson('/api/admin/omni/settings', ['notify' => ['booking_created' => ['enabled' => false, 'template' => 'x']]])->assertForbidden();
        $this->as($sales)->postJson('/api/admin/omni/simulate', ['channel' => 'sms', 'name' => 'x', 'text' => 'x'])->assertForbidden();

        $manager = $this->login('manager');
        $this->as($manager)->putJson('/api/admin/omni/settings', ['notify' => ['booking_created' => ['enabled' => false, 'template' => 'x']]])->assertOk();
        $b = $this->booking(Customer::create(['name' => 'คุณซี', 'phone' => '0833333333', 'tags' => []]));
        $this->assertFalse(OmniMessage::where('booking_id', $b->id)->exists());
    }

    public function test_roles_without_omni_permission_are_blocked(): void
    {
        $token = $this->login('accountant');
        $this->as($token)->getJson('/api/admin/omni/conversations')->assertForbidden();
    }
}
