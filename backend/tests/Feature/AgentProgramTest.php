<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\AgentCommission;
use App\Models\Booking;
use App\Models\Expense;
use App\Models\OmniMessage;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VehicleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Agent Program: apply → approve → referred booking → commission → approve → monthly payout. */
class AgentProgramTest extends TestCase
{
    use RefreshDatabase;

    private const PW = 'Correct-Horse-2026';

    private string $api;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleSeeder::class, RoleSeeder::class]);
        $this->api = '/api/'.config('rbac.api_prefix');
    }

    private function login(string $role): string
    {
        $u = User::create(['name' => "T $role", 'email' => "$role@test.local", 'password' => self::PW, 'role_id' => Role::where('key', $role)->value('id')]);
        $res = $this->postJson("{$this->api}/auth/login", ['email' => $u->email, 'password' => self::PW])->assertOk();

        return collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === config('rbac.cookie'))->getValue();
    }

    private function as(string $token)
    {
        return $this->withCredentials()->withUnencryptedCookie(config('rbac.cookie'), $token)->withHeader('X-Requested-With', 'XMLHttpRequest');
    }

    private function application(array $over = []): array
    {
        return $over + [
            'type' => 'person', 'name' => 'สมศักดิ์ ใจดี', 'phone' => '081-234-5678', 'email' => 'somsak@example.com',
            'tax_id' => '1102001234567', 'address' => '99/9 สุขุมวิท กรุงเทพฯ', 'bank_name' => 'กสิกรไทย',
            'bank_account_no' => '123-4-56789-0', 'bank_account_name' => 'สมศักดิ์ ใจดี', 'accept_terms' => true,
        ];
    }

    private function activeAgent(?float $rate = null): Agent
    {
        return Agent::create(['type' => 'person', 'name' => 'Agent Test', 'phone' => '0812345678', 'status' => 'active',
            'code' => Agent::nextCode(), 'commission_rate' => $rate, 'bank_account_no' => '1234567890', 'approved_at' => now()]);
    }

    private function book(?string $ref, string $phone = '080-000-0099'): Booking
    {
        $code = $this->postJson('/api/bookings', array_filter([
            'vehicle' => 'toyota-alphard-40', 'service_type' => 'airport', 'rental_type' => 'transfer',
            'pickup_at' => now()->addDays(3)->setTime(9, 0)->toIso8601String(), 'passengers' => 2,
            'customer_name' => 'ลูกค้า ทดสอบ', 'phone' => $phone, 'pickup_address' => 'สุขุมวิท 24', 'dropoff_address' => 'สุวรรณภูมิ',
            'agent_ref' => $ref,
        ]))->assertCreated()->json('code');

        return Booking::where('code', $code)->firstOrFail();
    }

    private function pay(Booking $b, string $plan = 'full'): void
    {
        $id = $this->postJson("/api/bookings/{$b->code}/payments", ['method' => 'qr_promptpay', 'plan' => $plan], ['X-Booking-Key' => $b->access_key])->assertCreated()->json('payment_id');
        $this->postJson("/api/payments/$id/mock-complete")->assertOk();
    }

    public function test_application_waits_for_approval_then_gets_a_working_code(): void
    {
        $this->postJson('/api/agents/apply', $this->application(['accept_terms' => false]))->assertStatus(422)->assertJsonValidationErrors('accept_terms');
        $this->postJson('/api/agents/apply', $this->application())->assertCreated();
        $this->postJson('/api/agents/apply', $this->application())->assertStatus(422); // same phone again

        $agent = Agent::firstOrFail();
        $this->assertSame('pending', $agent->status);
        $this->assertNull($agent->code);
        $this->assertSame('1234567890', $agent->bank_account_no);
        $this->assertStringNotContainsString('1234567890', (string) \DB::table('agents')->value('bank_account_no')); // stored encrypted

        $manager = $this->login('manager');
        $this->as($manager)->putJson("{$this->api}/agents/{$agent->id}", ['action' => 'approve', 'commission_rate' => 12])
            ->assertOk()->assertJsonPath('agent.status', 'active')->assertJsonPath('agent.code', 'AG-0001')->assertJsonPath('agent.effective_rate', 12);
        $this->getJson('/api/agents/ref/ag0001')->assertOk()->assertJsonPath('valid', true)->assertJsonPath('name', 'สมศักดิ์ ใจดี')->assertJsonMissing(['phone' => '0812345678']);

        $this->as($manager)->putJson("{$this->api}/agents/{$agent->id}", ['action' => 'suspend'])->assertOk();
        $this->getJson('/api/agents/ref/AG-0001')->assertJsonPath('valid', false);
    }

    public function test_referred_booking_earns_commission_on_payment_and_voids_on_cancel(): void
    {
        $agent = $this->activeAgent();
        $b = $this->book('AG-0001');
        $this->assertSame($agent->id, $b->agent_id);
        $this->assertSame('agent', $b->source);
        $this->assertStringStartsWith('APAG', $b->code);
        // The first message to the customer already carries the final number.
        $this->assertStringContainsString($b->code, OmniMessage::where('booking_id', $b->id)->where('event', 'booking_created')->value('body'));
        $this->assertEquals(10, $b->agent_rate);
        $this->assertSame(0, AgentCommission::count()); // nothing until the customer pays

        // A later rate change does not touch this booking.
        $agent->update(['commission_rate' => 20]);

        $this->pay($b, 'deposit');
        $c = AgentCommission::where('booking_id', $b->id)->firstOrFail();
        $b->refresh();
        $this->assertSame('pending', $c->status);
        $this->assertSame((int) $b->paid_amount, $c->base_amount);
        $this->assertSame((int) round($b->paid_amount * 0.10), $c->amount);

        $this->pay($b, 'full'); // the balance: the same commission grows
        $this->assertSame(1, AgentCommission::count());
        $this->assertSame((int) round($b->fresh()->paid_amount * 0.10), $c->fresh()->amount);

        $sales = $this->login('sales');
        $this->as($sales)->postJson("{$this->api}/orders/{$b->code}/status", ['status' => 'cancelled', 'reason' => 'ลูกค้ายกเลิก'])->assertOk();
        $this->assertSame('void', $c->fresh()->status);
    }

    public function test_no_commission_for_self_referral_or_unknown_codes(): void
    {
        $this->activeAgent();
        $own = $this->book('AG-0001', '081-234-5678'); // the agent's own phone
        $this->assertNull($own->agent_id);
        $this->assertStringStartsWith('APWB', $own->code);
        $this->assertNull($this->book('AG-0099')->agent_id);
        $this->assertSame('web', $this->book(null)->source);
    }

    public function test_approval_after_hold_days_then_monthly_payout_with_withholding_tax(): void
    {
        $this->activeAgent();
        $b = $this->book('AG-0001');
        $this->pay($b);
        $c = AgentCommission::firstOrFail();

        $manager = $this->login('manager');
        $accountant = $this->login('accountant');

        // Not completed yet: cannot be approved.
        $this->as($manager)->postJson("{$this->api}/commissions/approve", ['ids' => [$c->id]])->assertOk()->assertJsonPath('approved', 0);

        $b->refresh()->update(['status' => Booking::STATUS_COMPLETED]);
        $c->refresh();
        $this->assertTrue($c->eligible_at->isFuture()); // 7-day hold
        $this->as($manager)->postJson("{$this->api}/commissions/approve", ['ids' => [$c->id]])->assertJsonPath('approved', 0);

        $c->update(['eligible_at' => now()->subMinute()]); // the hold days have passed
        $this->as($accountant)->postJson("{$this->api}/commissions/approve", ['ids' => [$c->id]])->assertForbidden(); // payer cannot approve
        $this->as($manager)->getJson("{$this->api}/commissions?status=ready")->assertOk()->assertJsonCount(1, 'commissions');
        $this->as($manager)->postJson("{$this->api}/commissions/approve", ['ids' => [$c->id]])->assertJsonPath('approved', 1);

        // Payout: manager cannot, accountant can.
        $period = now()->format('Y-m');
        $this->as($manager)->postJson("{$this->api}/payouts", ['period' => $period])->assertForbidden();
        $res = $this->as($accountant)->postJson("{$this->api}/payouts", ['period' => $period])->assertOk();
        $gross = $c->fresh()->amount;
        $res->assertJsonPath('payouts.0.gross', $gross)
            ->assertJsonPath('payouts.0.withholding_tax', round($gross * 0.03, 2))
            ->assertJsonPath('payouts.0.agent.bank_account', '1234567890');
        $payoutId = $res->json('payouts.0.id');
        $this->as($accountant)->postJson("{$this->api}/payouts", ['period' => $period])->assertStatus(422); // nothing left

        $this->as($accountant)->postJson("{$this->api}/payouts/$payoutId/paid", ['transfer_ref' => 'TRF-001'])->assertOk()->assertJsonPath('payout.status', 'paid');
        $this->assertSame('paid', $c->fresh()->status);
        $e = Expense::where('category', 'commission')->firstOrFail();
        $this->assertSame($gross, $e->amount);
        $this->assertSame((int) round($gross * 0.03), $e->withholding_tax);

        // A paid commission is locked: cancelling afterwards or moving the agent does not change it.
        $this->as($manager)->putJson("{$this->api}/orders/{$b->code}/agent", ['agent_id' => null])->assertStatus(422);
        $this->as($accountant)->get("{$this->api}/payouts/$payoutId/export?format=csv")->assertOk();
    }

    public function test_permissions_and_masked_bank_account(): void
    {
        $agent = $this->activeAgent();
        $sales = $this->login('sales');
        $this->as($sales)->getJson("{$this->api}/agents")->assertOk()->assertJsonPath('agents.0.bank_account', '••••7890');
        $this->as($sales)->getJson("{$this->api}/agents/{$agent->id}")->assertOk()->assertJsonPath('agent.bank_account', '••••7890');
        $this->as($sales)->putJson("{$this->api}/agents/{$agent->id}", ['action' => 'suspend'])->assertForbidden();
        $this->as($sales)->postJson("{$this->api}/commissions/approve", ['ids' => [1]])->assertForbidden();

        $dispatcher = $this->login('dispatcher');
        $this->as($dispatcher)->getJson("{$this->api}/agents")->assertForbidden();
    }

    public function test_staff_can_attach_an_agent_to_an_existing_booking(): void
    {
        $agent = $this->activeAgent(12);
        $b = $this->book(null);
        $this->pay($b);

        $manager = $this->login('manager');
        $this->as($manager)->putJson("{$this->api}/orders/{$b->code}/agent", ['agent_id' => $agent->id])
            ->assertOk()->assertJsonPath('order.agent.code', 'AG-0001')->assertJsonPath('order.agent.rate', 12);
        $c = AgentCommission::where('booking_id', $b->id)->firstOrFail();
        $this->assertSame((int) round($b->fresh()->paid_amount * 0.12), $c->amount);

        $this->as($manager)->putJson("{$this->api}/orders/{$b->code}/agent", ['agent_id' => null])->assertOk();
        $this->assertSame('void', $c->fresh()->status);
        $this->assertSame('web', $b->fresh()->source);
    }
}
