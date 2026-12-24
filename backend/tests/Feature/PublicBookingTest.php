<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Payment;
use App\Models\Vehicle;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VehicleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Customer side of the flow: book on the website, pay in mock mode, see the status page. */
class PublicBookingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleSeeder::class, RoleSeeder::class]);
    }

    public function test_seeding_again_keeps_the_fleet_as_staff_left_it(): void
    {
        Vehicle::where('slug', 'toyota-alphard-40')->update(['base_fare' => 9999]);
        Vehicle::where('slug', 'toyota-alphard-30')->delete();
        $count = Vehicle::count();

        $this->seed(VehicleSeeder::class);

        $this->assertEquals(9999, Vehicle::where('slug', 'toyota-alphard-40')->value('base_fare'));
        $this->assertSame($count, Vehicle::count());
    }

    private function book(array $extra = []): string
    {
        return $this->postJson('/api/bookings', $extra + [
            'vehicle' => 'toyota-alphard-40',
            'service_type' => 'airport',
            'rental_type' => 'transfer',
            'pickup_at' => now()->addDays(3)->setTime(9, 0)->toIso8601String(),
            'passengers' => 2,
            'customer_name' => 'ทดสอบ เว็บ',
            'phone' => '080-000-0099',
            'pickup_address' => 'สุขุมวิท 24',
            'dropoff_address' => 'สุวรรณภูมิ',
        ])->assertCreated()->assertJsonPath('status', 'pending_payment')->json('code');
    }

    private function key(string $code): array
    {
        return ['X-Booking-Key' => Booking::where('code', $code)->value('access_key')];
    }

    private function pay(string $code, string $plan): int
    {
        return $this->postJson("/api/bookings/$code/payments", ['method' => 'qr_promptpay', 'plan' => $plan], $this->key($code))->assertCreated()->json('payment_id');
    }

    public function test_the_booking_number_tells_the_channel(): void
    {
        foreach (['line' => 'APLN', 'facebook' => 'APFB', 'whatsapp' => 'APWA', 'wechat' => 'APWC'] as $channel => $prefix) {
            $b = Booking::where('code', $this->book(['channel' => $channel]))->firstOrFail();
            $this->assertMatchesRegularExpression("/^{$prefix}[A-Z0-9]{6}$/", $b->code);
            $this->assertSame($channel, $b->channel());
        }
        $this->assertStringStartsWith('APWB', $this->book());
        // Only a real referral makes an agent booking, and an unknown channel never costs a booking.
        $this->assertStringStartsWith('APWB', $this->book(['channel' => 'agent']));
        $this->assertStringStartsWith('APWB', $this->book(['channel' => 'tiktok']));
    }

    public function test_older_numbers_still_open(): void
    {
        $b = Booking::where('code', $this->book())->firstOrFail();
        // The oldest ones tell no channel, even when chance put a channel's letters after the AP.
        foreach (['AP8S55LE' => null, 'APWB55LE' => null, 'LN8S55LE' => 'line'] as $code => $channel) {
            $b->forceFill(['code' => $code])->saveQuietly();

            $this->assertSame($channel, $b->channel());
            $this->postJson('/api/bookings/lookup', ['code' => strtolower($code), 'phone' => '0800000099'])->assertOk()->assertJsonPath('code', $code);
            $this->getJson("/api/bookings/$code", $this->key($code))->assertOk();
        }
    }

    public function test_booking_deposit_and_balance_after_the_trip(): void
    {
        $code = $this->book();
        $b = Booking::where('code', $code)->firstOrFail();
        $this->assertSame('web', $b->source);

        $this->postJson('/api/payments/'.$this->pay($code, 'deposit').'/mock-complete')->assertOk();
        $this->getJson("/api/bookings/$code", $this->key($code))->assertOk()
            ->assertJsonPath('status', 'deposit_paid')
            ->assertJsonPath('paid_amount', $b->depositAmount())
            ->assertJsonPath('price_confirmed', false);

        // Trip done with a balance left: the customer can still pay it.
        $b->update(['status' => Booking::STATUS_COMPLETED]);
        $this->postJson('/api/payments/'.$this->pay($code, 'full').'/mock-complete')->assertOk();
        $this->getJson("/api/bookings/$code", $this->key($code))->assertJsonPath('outstanding', 0)->assertJsonPath('status', 'completed');
        $this->postJson("/api/bookings/$code/payments", ['method' => 'card', 'plan' => 'full'], $this->key($code))->assertStatus(409); // nothing left to pay
    }

    public function test_cancelled_bookings_cannot_be_paid_and_staff_price_wording_stays_internal(): void
    {
        $code = $this->book();
        $b = Booking::where('code', $code)->firstOrFail();
        $b->update(['price_adjustments' => [['label' => Booking::PRICE_OVERRIDE_LABEL, 'amount' => 200]], 'price_status' => 'confirmed']);

        $res = $this->getJson("/api/bookings/$code", $this->key($code))->assertOk()->assertJsonPath('price_confirmed', true);
        $labels = array_column($res->json('price_breakdown'), 'label');
        $this->assertNotContains(Booking::PRICE_OVERRIDE_LABEL, $labels);
        $this->assertContains('ปรับราคาตามที่ทีมงานยืนยัน', $labels);

        $b->update(['status' => Booking::STATUS_CANCELLED]);
        $this->postJson("/api/bookings/$code/payments", ['method' => 'card', 'plan' => 'full'], $this->key($code))->assertStatus(409);
        $this->assertSame(0, Payment::where('booking_id', $b->id)->count());
    }

    public function test_a_booking_opens_only_with_its_key_or_the_phone_number(): void
    {
        $code = $this->book();
        $b = Booking::where('code', $code)->firstOrFail();
        $this->assertSame(32, strlen($b->access_key));
        $this->assertArrayNotHasKey('access_key', $b->toArray());
        // An existing and an unknown number are answered alike.
        $known = $this->getJson("/api/bookings/$code", ['X-Booking-Key' => 'wrong'])->assertForbidden()->json('message');
        $this->assertSame($known, $this->getJson('/api/bookings/APNOPE00')->assertForbidden()->json('message'));
        $this->getJson("/api/bookings/$code")->assertForbidden();
        $this->postJson("/api/bookings/$code/payments", ['method' => 'card', 'plan' => 'full'])->assertForbidden();

        $miss = $this->postJson('/api/bookings/lookup', ['code' => $code, 'phone' => '0811111111'])->assertStatus(422)->json('message');
        $this->assertSame($miss, $this->postJson('/api/bookings/lookup', ['code' => 'APNOPE00', 'phone' => '0800000099'])->assertStatus(422)->json('message'));
        // Any way of writing the same number, and lower case, is fine.
        $this->postJson('/api/bookings/lookup', ['code' => strtolower($code), 'phone' => '+66 80-000-0099'])->assertOk()->assertJsonPath('key', $b->access_key)->assertJsonPath('phone', '080••••099');
    }

    public function test_guessing_is_stopped_per_booking_and_per_visitor(): void
    {
        $code = $this->book();
        $try = fn (string $c, string $phone, string $ip) => $this->withServerVariables(['REMOTE_ADDR' => $ip])->postJson('/api/bookings/lookup', ['code' => $c, 'phone' => $phone]);
        for ($i = 0; $i < 5; $i++) {
            $try($code, "081111111$i", "10.0.0.$i")->assertStatus(422); // a new address every time
        }
        $try($code, '0800000099', '10.0.0.9')->assertStatus(429); // even the right number has to wait
        $this->getJson("/api/bookings/$code", $this->key($code))->assertOk(); // the customer's link still works
        for ($i = 0; $i < 10; $i++) {
            $try("APAAAA0$i", '0800000099', '10.0.1.1')->assertStatus(422);
        }
        $try('APBBBB00', '0800000099', '10.0.1.1')->assertStatus(429);
        $this->travel(16)->minutes();
        $try($code, '0800000099', '10.0.1.1')->assertOk();
    }

    public function test_driver_is_shown_only_around_the_trip_and_addresses_fade(): void
    {
        $code = $this->book();
        $d = \App\Models\Driver::create(['name' => 'สมชาย', 'phone' => '0812223333', 'status' => 'active', 'languages' => ['th'], 'plate_no' => 'กข 1']);
        $b = Booking::where('code', $code)->firstOrFail();
        $get = fn () => $this->getJson("/api/bookings/$code", $this->key($code))->assertOk();
        $b->update(['driver_id' => $d->id, 'driver_response' => 'pending', 'status' => 'confirmed', 'paid_amount' => $b->total()]);
        $get()->assertJsonPath('driver', null);
        $b->update(['driver_response' => 'accepted']);
        $get()->assertJsonPath('driver.plate', 'กข 1')->assertJsonPath('driver.phone', null);
        $this->travelTo($b->pickup_at->copy()->subHours(2));
        $get()->assertJsonPath('driver.phone', '0812223333');
        $b->update(['trip_status' => 'closed', 'status' => 'completed']);
        $get()->assertJsonPath('driver', null)->assertJsonPath('pickup_address', 'สุขุมวิท 24');
        $this->travel(40)->days();
        $this->assertNotSame('สุขุมวิท 24', $get()->json('pickup_address'));
    }

    public function test_staff_can_replace_a_leaked_link(): void
    {
        $code = $this->book();
        $old = $this->key($code);
        $this->postJson("/api/admin/orders/$code/customer-link")->assertUnauthorized();
        $u = \App\Models\User::create(['name' => 'm', 'email' => 'm@t.local', 'password' => 'Correct-Horse-2026', 'role_id' => \App\Models\Role::where('key', 'manager')->value('id')]);
        $res = $this->postJson('/api/admin/auth/login', ['email' => $u->email, 'password' => 'Correct-Horse-2026'])->assertOk();
        $token = collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === 'ap756_admin')->getValue();
        $link = $this->withCredentials()->withUnencryptedCookie('ap756_admin', $token)->withHeader('X-Requested-With', 'XMLHttpRequest')
            ->postJson("/api/admin/orders/$code/customer-link")->assertOk()->json('customer_link');
        $this->assertStringEndsWith("/booking/$code?k=".$this->key($code)['X-Booking-Key'], $link);
        $this->getJson("/api/bookings/$code", $old)->assertForbidden();
        $this->getJson("/api/bookings/$code", $this->key($code))->assertOk();
    }
}
