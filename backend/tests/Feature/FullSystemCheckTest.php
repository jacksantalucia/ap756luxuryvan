<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Agent;
use App\Models\AgentCommission;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\Driver;
use App\Models\Expense;
use App\Models\Role;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\WorkDay;
use App\Services\AgentCommissions;
use App\Services\DriverRules;
use App\Services\JobOffers;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VehicleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Tests\TestCase;

/** Cases found by testing the whole system end to end (December 2026). */
class FullSystemCheckTest extends TestCase
{
    use RefreshDatabase;

    private const PW = 'Correct-Horse-2026';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleSeeder::class, RoleSeeder::class]);
    }

    private function staff(string $role, ?Role $custom = null): User
    {
        return User::create(['name' => "Test $role", 'email' => "$role@test.local", 'password' => self::PW, 'role_id' => $custom?->id ?? Role::where('key', $role)->value('id')]);
    }

    private function as(User $u)
    {
        $this->flushHeaders();
        $res = $this->postJson('/api/admin/auth/login', ['email' => $u->email, 'password' => self::PW])->assertOk();
        $token = collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === config('rbac.cookie'))->getValue();

        return $this->withCredentials()->withUnencryptedCookie(config('rbac.cookie'), $token)->withHeader('X-Requested-With', 'XMLHttpRequest');
    }

    private function driver(string $phone = '0812345678', bool $portal = true): Driver
    {
        $user = $portal ? User::create(['name' => 'คนขับ', 'email' => "d$phone@t.local", 'phone' => $phone, 'password' => self::PW, 'role_id' => Role::where('key', 'driver')->value('id')]) : null;

        return Driver::create(['name' => 'คนขับ '.$phone, 'phone' => $phone, 'status' => 'active', 'languages' => ['th'], 'vehicle_id' => Vehicle::first()->id, 'plate_no' => 'กข 1', 'user_id' => $user?->id])->fresh();
    }

    private function asDriver(Driver $d)
    {
        $this->flushHeaders();
        $res = $this->postJson('/api/driver/auth/login', ['phone' => $d->phone, 'password' => self::PW])->assertOk();
        $token = collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === 'ap756_driver')->getValue();

        return $this->withCredentials()->withUnencryptedCookie('ap756_driver', $token)->withHeader('X-Requested-With', 'XMLHttpRequest');
    }

    private function booking(array $attrs = []): Booking
    {
        $c = Customer::firstOrCreate(['phone' => '0890000000'], ['name' => 'ลูกค้า ทดสอบ', 'tags' => []]);

        return Booking::create($attrs + [
            'vehicle_id' => Vehicle::first()->id, 'customer_id' => $c->id, 'customer_name' => $c->name, 'phone' => $c->phone,
            'service_type' => 'private', 'rental_type' => 'transfer', 'pickup_address' => 'A', 'dropoff_address' => 'B',
            'pickup_at' => now()->addHours(5), 'passengers' => 2, 'estimated_price' => 4000, 'price_breakdown' => [], 'status' => Booking::STATUS_CONFIRMED,
        ])->fresh();
    }

    private function trip(array $over = []): array
    {
        return $over + ['vehicle' => 'toyota-alphard-40', 'service_type' => 'private', 'rental_type' => 'transfer', 'pickup_at' => now()->addDays(2)->toIso8601String(),
            'passengers' => 2, 'customer_name' => 'ทดสอบ', 'phone' => '0800000099', 'pickup_address' => 'A', 'dropoff_address' => 'B'];
    }

    private function payLink(Booking $b, string $plan): int
    {
        return $this->postJson("/api/bookings/{$b->code}/payments", ['method' => 'card', 'plan' => $plan], ['X-Booking-Key' => $b->access_key])->assertCreated()->json('payment_id');
    }

    // ---------- website ----------

    public function test_price_checks_do_not_use_up_the_booking_limit(): void
    {
        foreach (range(1, 12) as $ignored) {
            $this->postJson('/api/quote', $this->trip())->assertOk();
        }
        $this->postJson('/api/bookings', $this->trip())->assertCreated();
        foreach (range(1, 9) as $ignored) {
            $this->postJson('/api/bookings', $this->trip());
        }
        $this->postJson('/api/bookings', $this->trip())->assertStatus(429)->assertJsonPath('message', 'ทำรายการถี่เกินไป กรุณารอสักครู่แล้วลองใหม่');
    }

    public function test_unreasonable_rental_periods_are_refused(): void
    {
        $start = now()->addDays(2);
        $this->postJson('/api/bookings', $this->trip(['rental_type' => 'daily', 'pickup_at' => $start->toIso8601String(), 'return_at' => $start->copy()->addDays(59)->toIso8601String()]))->assertCreated();
        $this->postJson('/api/bookings', $this->trip(['rental_type' => 'hourly', 'pickup_at' => $start->toIso8601String(), 'return_at' => $start->copy()->addYears(40)->toIso8601String()]))->assertStatus(422)->assertJsonValidationErrors('return_at');
        $this->postJson('/api/bookings', $this->trip(['pickup_at' => '9999-01-01T10:00']))->assertStatus(422)->assertJsonValidationErrors('pickup_at');
    }

    public function test_missing_booking_gives_a_plain_message(): void
    {
        $this->getJson('/api/vehicles/nope')->assertNotFound()->assertExactJson(['message' => 'ไม่พบข้อมูลที่ต้องการ']);
        $this->getJson('/api/nowhere')->assertNotFound()->assertJsonPath('message', 'ไม่พบข้อมูลที่ต้องการ');
    }

    public function test_second_payment_link_cannot_be_paid_twice(): void
    {
        $b = $this->booking(['status' => Booking::STATUS_PENDING_PAYMENT]);
        $deposit = $this->payLink($b, 'deposit');
        $full = $this->payLink($b, 'full');
        $this->postJson("/api/payments/$full/mock-complete")->assertOk();
        $this->postJson("/api/payments/$deposit/mock-complete")->assertStatus(409);
        $this->assertSame(4000, (int) $b->fresh()->paid_amount);
        // Reloading the checkout of a payment that went through is harmless.
        $this->postJson("/api/payments/$full/mock-complete")->assertOk();
        $this->assertSame(4000, (int) $b->fresh()->paid_amount);
    }

    public function test_money_for_a_cancelled_or_fully_paid_booking_is_kept_and_flagged_for_refund(): void
    {
        $b = $this->booking(['status' => Booking::STATUS_PENDING_PAYMENT]);
        $payment = $b->payments()->create(['provider' => 'beam', 'method' => 'card', 'plan' => 'deposit', 'amount_satang' => 120000, 'reference_id' => 'X1', 'status' => 'pending']);
        $b->update(['status' => Booking::STATUS_CANCELLED]);
        app(\App\Services\PaymentSettlement::class)->markPaid($payment);
        $this->assertSame(Booking::STATUS_CANCELLED, $b->fresh()->status);
        $this->assertSame(1200, (int) $b->fresh()->paid_amount);
        $this->assertTrue(ActivityLog::where('action', 'order.refund_due')->where('subject_id', $b->id)->exists());

        $c = $this->booking(['status' => Booking::STATUS_PAID, 'paid_amount' => 4000]);
        $extra = $c->payments()->create(['provider' => 'beam', 'method' => 'card', 'plan' => 'deposit', 'amount_satang' => 120000, 'reference_id' => 'X2', 'status' => 'pending']);
        app(\App\Services\PaymentSettlement::class)->markPaid($extra);
        $this->assertTrue(ActivityLog::where('action', 'order.refund_due')->where('subject_id', $c->id)->exists());
    }

    public function test_an_overpaid_order_can_still_be_confirmed(): void
    {
        $b = $this->booking(['status' => Booking::STATUS_PAID, 'paid_amount' => 5000, 'estimated_price' => 4000, 'final_price' => null]);
        $api = $this->as($this->staff('manager'));
        $api->postJson("/api/admin/orders/{$b->code}/review", ['final_price' => 3500])->assertStatus(422);
        $api->postJson("/api/admin/orders/{$b->code}/review", ['adjustments' => []])->assertOk();
        $this->assertSame('confirmed', $b->fresh()->price_status);
        $this->assertSame(Booking::STATUS_PAID, $b->fresh()->status);
    }

    public function test_test_payments_are_off_in_production(): void
    {
        $b = $this->booking(['status' => Booking::STATUS_PENDING_PAYMENT]);
        $id = $this->payLink($b, 'deposit');
        $this->app['env'] = 'production';
        $this->postJson("/api/payments/$id/mock-complete")->assertNotFound();
        $this->postJson("/api/bookings/{$b->code}/payments", ['method' => 'card', 'plan' => 'full'], ['X-Booking-Key' => $b->access_key])->assertStatus(503);
        $this->app['env'] = 'testing';
        $this->assertSame(0, (int) $b->fresh()->paid_amount);
    }

    // ---------- back office ----------

    public function test_order_search_by_name_and_bad_dates(): void
    {
        $this->booking(['customer_name' => 'คุณสมหญิง', 'phone' => '0811112222']);
        $this->booking(['customer_name' => 'Mr. John', 'phone' => '0833334444']);
        $api = $this->as($this->staff('sales'));
        $api->getJson('/api/admin/orders?q='.urlencode('สมหญิง'))->assertOk()->assertJsonPath('meta.total', 1);
        $api->getJson('/api/admin/orders?q='.urlencode('083-333'))->assertJsonPath('meta.total', 1);
        $api->getJson('/api/admin/orders?q=nobody')->assertJsonPath('meta.total', 0);
        $api->getJson('/api/admin/orders?from=abc')->assertStatus(422);
        $this->as($this->staff('accountant'))->getJson('/api/admin/expenses?from=abc')->assertStatus(422);
    }

    public function test_user_email_is_saved_lowercase_and_driver_accounts_come_from_the_drivers_page(): void
    {
        $api = $this->as($this->staff('it_admin'));
        $sales = Role::where('key', 'sales')->value('id');
        $temp = $api->postJson('/api/admin/users', ['name' => 'A', 'email' => 'New.Person@Test.Local', 'role_id' => $sales])->assertCreated()->json('temporary_password');
        $api->postJson('/api/admin/users', ['name' => 'B', 'email' => 'new.person@test.local', 'role_id' => $sales])->assertStatus(422);
        $api->postJson('/api/admin/users', ['name' => 'C', 'email' => 'c@test.local', 'role_id' => Role::where('key', 'driver')->value('id')])->assertStatus(422);
        $this->flushHeaders();
        $this->postJson('/api/admin/auth/login', ['email' => 'New.Person@test.local', 'password' => $temp])->assertOk();
    }

    public function test_only_an_it_admin_can_change_an_it_admin_account(): void
    {
        $super = $this->staff('it_admin');
        $hr = Role::create(['key' => 'hr', 'name' => 'HR', 'permissions' => ['users.manage'], 'is_system' => false]);
        $api = $this->as($this->staff('hr', $hr));
        $api->postJson("/api/admin/users/{$super->id}/reset-password")->assertForbidden();
        $api->putJson("/api/admin/users/{$super->id}", ['email' => 'mine@test.local'])->assertForbidden();
        $api->postJson("/api/admin/users/{$super->id}/revoke-sessions")->assertForbidden();
        $api->postJson('/api/admin/users/'.$this->staff('sales')->id.'/reset-password')->assertOk();
    }

    public function test_dispatch_warns_about_long_rentals_and_unavailable_drivers(): void
    {
        $api = $this->as($this->staff('dispatcher'));
        $d = $this->driver(portal: false);
        $this->booking(['driver_id' => $d->id, 'rental_type' => 'daily', 'pickup_at' => now()->subDays(6), 'return_at' => now()->addDays(3)]);
        $new = $this->booking(['pickup_at' => now()->addDay()]);
        $api->postJson("/api/admin/dispatch/{$new->code}/assign", ['driver_id' => $d->id])->assertStatus(409)->assertJsonPath('code', 'conflict');

        $off = $this->driver('0812345679', false);
        $off->update(['status' => 'off']);
        $api->postJson("/api/admin/dispatch/{$new->code}/assign", ['driver_id' => $off->id])->assertStatus(409);
        $api->postJson("/api/admin/dispatch/{$new->code}/assign", ['driver_id' => $off->id, 'force' => true])->assertOk();
    }

    public function test_driver_with_upcoming_jobs_cannot_be_removed_and_deleting_closes_the_account(): void
    {
        $api = $this->as($this->staff('manager'));
        $d = $this->driver();
        $b = $this->booking(['driver_id' => $d->id]);
        $api->deleteJson("/api/admin/drivers/{$d->id}")->assertStatus(422);
        $api->putJson("/api/admin/drivers/{$d->id}", ['name' => $d->name, 'phone' => $d->phone, 'status' => 'inactive'])->assertStatus(422);
        $b->update(['driver_id' => null]);
        $api->deleteJson("/api/admin/drivers/{$d->id}")->assertOk();
        $this->assertFalse((bool) User::find($d->user_id)->is_active);
    }

    public function test_reopened_work_day_is_paid_once(): void
    {
        $api = $this->as($this->staff('manager'));
        $d = $this->driver();
        $w = WorkDay::create(['driver_id' => $d->id, 'work_date' => now()->toDateString(), 'status' => 'pending', 'ot_amount' => 0, 'allowance' => 200])->fresh();
        $api->postJson("/api/admin/work-days/{$w->id}/review", ['decision' => 'approved'])->assertOk();
        $api->postJson("/api/admin/work-days/{$w->id}/review", ['decision' => 'approved'])->assertStatus(422);
        $w->refresh()->update(['status' => 'pending', 'ot_amount' => 300]); // an evening trip reopened the day
        $api->postJson("/api/admin/work-days/{$w->id}/review", ['decision' => 'approved'])->assertOk();
        $this->assertSame([500], Expense::where('driver_id', $d->id)->pluck('amount')->map(fn ($a) => (int) $a)->all());
        $w->refresh()->update(['status' => 'pending']);
        $api->postJson("/api/admin/work-days/{$w->id}/review", ['decision' => 'rejected', 'reason' => 'ลงเวลาผิด'])->assertOk();
        $this->assertSame(0, Expense::where('driver_id', $d->id)->count());
    }

    /** Runs a trip from start to closing and returns its work days as "date start-end regular/OT allowance". */
    private function workDays(Driver $d, string $pickup, ?string $return, string $closed, string $rental = 'daily', array $readAt = []): array
    {
        WorkDay::query()->delete();
        Booking::query()->delete();
        $at = fn (string $t) => \Illuminate\Support\Carbon::parse($t, 'Asia/Bangkok');
        $b = $this->booking(['driver_id' => $d->id, 'driver_response' => 'accepted', 'rental_type' => $rental, 'pickup_at' => $at($pickup), 'return_at' => $return ? $at($return) : null]);
        $this->travelTo($at($pickup));
        $b->update(['trip_status' => 'started']);
        DriverRules::syncTrip($b, 'started');
        foreach ($readAt as $t) {
            $this->travelTo($at($t));
            DriverRules::rollOver();
        }
        $this->travelTo($at($closed));
        $b->update(['trip_status' => 'closed']);
        DriverRules::syncTrip($b->fresh(), 'closed');

        return WorkDay::orderBy('work_date')->get()->map(fn ($w) => $w->work_date->format('d').' '.$w->clock_in->timezone('Asia/Bangkok')->format('H:i').'-'.$w->clock_out->timezone('Asia/Bangkok')->format('H:i')." {$w->regular_minutes}/{$w->ot_minutes} {$w->allowance}")->all();
    }

    public function test_a_trip_over_several_days_is_paid_day_by_day(): void
    {
        $d = $this->driver();
        $three = ['13 09:00-19:00 600/0 200', '14 09:00-19:00 600/0 200', '15 09:00-23:00 600/240 200'];
        $this->assertSame($three, $this->workDays($d, '2027-01-13 09:00', '2027-01-15 17:00', '2027-01-15 23:00'));
        // The same result when the days were already split while the trip was running.
        $this->assertSame($three, $this->workDays($d, '2027-01-13 09:00', '2027-01-15 17:00', '2027-01-15 23:00', 'daily', ['2027-01-14 08:00', '2027-01-14 12:00', '2027-01-15 12:00']));
        // Closed after midnight: still the evening of the last day.
        $this->assertSame(['13 09:00-19:00 600/0 200', '14 09:00-01:00 600/360 200'], $this->workDays($d, '2027-01-13 09:00', '2027-01-14 23:00', '2027-01-15 01:00'));
        // An early end on the last morning earns no OT for the night before.
        $this->assertSame(['13 09:00-19:00 600/0 200', '14 09:00-19:00 600/0 200', '15 00:00-07:00 420/0 200'], $this->workDays($d, '2027-01-13 09:00', '2027-01-15 07:00', '2027-01-15 07:00'));
        // One long evening and a one-way trip past midnight stay one continuous shift.
        $this->assertSame(['13 14:00-02:00 600/120 0'], $this->workDays($d, '2027-01-13 14:00', '2027-01-14 02:00', '2027-01-14 02:00', 'hourly'));
        $this->assertSame(['13 20:00-07:00 600/60 0'], $this->workDays($d, '2027-01-13 20:00', null, '2027-01-14 07:00', 'transfer'));
    }

    public function test_driver_sees_today_of_a_running_trip_and_staff_can_correct_the_hours(): void
    {
        $d = $this->driver();
        $start = now('Asia/Bangkok')->addDays(3)->setTime(9, 0);
        $b = $this->booking(['driver_id' => $d->id, 'driver_response' => 'accepted', 'rental_type' => 'daily', 'pickup_at' => $start, 'return_at' => $start->copy()->addDays(2)->setTime(17, 0), 'trip_status' => 'started']);
        $this->travelTo($start);
        DriverRules::syncTrip($b, 'started');
        $this->travelTo($start->copy()->setTime(22, 0)); // the trip goes on tomorrow: no OT is promised yet
        $this->asDriver($d)->getJson('/api/driver/time')->assertOk()->assertJsonPath('today.status', 'open')->assertJsonPath('today.clock_out', null)->assertJsonPath('today.worked_minutes', 600)->assertJsonPath('today.ot_minutes', 0);
        $this->travelTo($start->copy()->addDay()->setTime(12, 0));
        $this->asDriver($d)->getJson('/api/driver/time')->assertOk()->assertJsonPath('today.worked_minutes', 180)->assertJsonPath('today.allowance', 200);

        $api = $this->as($this->staff('manager'));
        [$first, $open] = WorkDay::orderBy('work_date')->get()->all();
        $this->assertSame(['pending', 'open'], [$first->status, $open->status]);
        $api->putJson("/api/admin/work-days/{$open->id}", ['clock_in' => '09:00', 'clock_out' => '19:00'])->assertStatus(422);
        $api->putJson("/api/admin/work-days/{$first->id}", ['clock_in' => '09:00', 'clock_out' => '09:00'])->assertStatus(422)->assertJsonValidationErrors('clock_out');
        $api->putJson("/api/admin/work-days/{$first->id}", ['clock_in' => '09:00', 'clock_out' => '00:30'])->assertOk();
        $first->refresh();
        $this->assertSame([600, 330, 825, 200, 'pending'], [$first->regular_minutes, $first->ot_minutes, $first->ot_amount, $first->allowance, $first->status]);
        $api->postJson("/api/admin/work-days/{$first->id}/review", ['decision' => 'approved'])->assertOk();
        $api->putJson("/api/admin/work-days/{$first->id}", ['clock_in' => '09:00', 'clock_out' => '19:00'])->assertStatus(422); // already in the finance report
        $this->as($this->staff('sales'))->putJson("/api/admin/work-days/{$first->id}", ['clock_in' => '09:00', 'clock_out' => '19:00'])->assertForbidden();
    }

    public function test_commission_taken_out_of_a_prepared_payout_is_not_paid(): void
    {
        $by = $this->staff('accountant');
        $agent = Agent::create(['type' => 'person', 'name' => 'Agent', 'phone' => '0899998888', 'status' => 'active', 'code' => Agent::nextCode(), 'approved_at' => now()]);
        $make = fn () => tap($this->booking(['agent_id' => $agent->id, 'agent_rate' => 10, 'paid_amount' => 4000, 'status' => Booking::STATUS_COMPLETED]), fn ($b) => AgentCommission::create(['booking_id' => $b->id, 'agent_id' => $agent->id, 'base_amount' => 4000, 'rate' => 10, 'amount' => 400, 'status' => 'approved', 'eligible_at' => now()]));
        [$a] = [$make(), $make()];
        $payout = app(AgentCommissions::class)->buildPayouts(now()->format('Y-m'), $by)->first();
        $this->assertSame(800, (int) $payout->gross);
        $a->update(['status' => Booking::STATUS_CANCELLED]);
        $this->assertSame(400, (int) $payout->fresh()->gross);
        $this->assertSame(400, (int) app(AgentCommissions::class)->markPaid($payout, 'T1', $by)->gross);
    }

    // ---------- driver portal ----------

    public function test_late_answer_releases_the_job_and_cancelled_offers_disappear(): void
    {
        $d = $this->driver();
        $late = $this->booking();
        app(JobOffers::class)->offer($late, $d);
        $late->update(['offer_expires_at' => now()->subMinute()]);
        try {
            app(JobOffers::class)->respond($late, $d, true);
            $this->fail('a late answer must be refused');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
            $this->assertSame(422, $e->getStatusCode());
        }
        $this->assertSame('expired', $late->fresh()->driver_response);
        $this->assertNull($late->fresh()->driver_id);

        $gone = $this->booking();
        app(JobOffers::class)->offer($gone, $d);
        $gone->update(['status' => Booking::STATUS_CANCELLED]);
        $api = $this->asDriver($d);
        $api->getJson('/api/driver/home')->assertOk()->assertJsonCount(0, 'offers');
        $api->postJson("/api/driver/jobs/{$gone->code}/respond", ['accept' => true])->assertStatus(422);
    }

    public function test_only_web_links_are_kept_as_map_links(): void
    {
        $b = $this->booking(['pickup_map_url' => 'javascript:alert(1)', 'dropoff_map_url' => "Siam\nhttps://maps.app.goo.gl/abc"]);
        $this->getJson("/api/bookings/{$b->code}", ['X-Booking-Key' => $b->access_key])->assertOk()
            ->assertJsonPath('pickup_map_url', null)
            ->assertJsonPath('dropoff_map_url', 'https://maps.app.goo.gl/abc');
        $this->assertSame('https://www.google.com/maps?q=13.7,100.5', Booking::webLink('javascript:alert(1)//https://www.google.com/maps?q=13.7,100.5'));
    }

    public function test_an_unpaid_booking_tells_the_customer_when_to_pay(): void
    {
        $b = $this->booking(['status' => Booking::STATUS_PENDING_PAYMENT]);
        $this->getJson("/api/bookings/{$b->code}", ['X-Booking-Key' => $b->access_key])->assertOk()->assertJsonPath('pay_by', $b->created_at->copy()->addHours(2)->toIso8601String());
        $b->update(['status' => Booking::STATUS_PAID]);
        $this->getJson("/api/bookings/{$b->code}", ['X-Booking-Key' => $b->access_key])->assertJsonPath('pay_by', null);
    }

    public function test_trips_that_pass_midnight_stay_on_the_driver_home(): void
    {
        $d = $this->driver();
        $mine = ['driver_id' => $d->id, 'driver_response' => 'accepted'];
        $running = $this->booking($mine + ['pickup_at' => now()->subDays(2), 'trip_status' => 'picked_up']);
        $rental = $this->booking($mine + ['pickup_at' => now()->subDays(2), 'return_at' => now()->addDay(), 'rental_type' => 'daily']);
        $this->booking($mine + ['pickup_at' => now()->subDays(4)]); // never started, long past
        $cancelled = $this->booking($mine + ['pickup_at' => now()->setTime(12, 0), 'status' => Booking::STATUS_CANCELLED]);
        $codes = collect($this->asDriver($d)->getJson('/api/driver/home')->assertOk()->json('today'))->pluck('code')->all();
        sort($codes);
        $want = [$running->code, $rental->code, $cancelled->code];
        sort($want);
        $this->assertSame($want, $codes);
    }

    public function test_closing_completes_an_unpaid_job_and_a_closed_job_cannot_start_again(): void
    {
        $d = $this->driver();
        $b = $this->booking(['driver_id' => $d->id, 'driver_response' => 'accepted', 'status' => Booking::STATUS_PENDING_PAYMENT, 'trip_status' => 'dropped_off', 'created_at' => now()->subHours(5)]);
        $unpaid = $this->booking(['status' => Booking::STATUS_PENDING_PAYMENT, 'created_at' => now()->subHours(5)]);
        Artisan::call('schedule:list'); // loads routes/console.php
        foreach (Schedule::events() as $e) {
            if ($e instanceof \Illuminate\Console\Scheduling\CallbackEvent) {
                $e->run($this->app);
            }
        }
        $this->assertSame(Booking::STATUS_PENDING_PAYMENT, $b->fresh()->status, 'a running trip does not expire');
        $this->assertSame(Booking::STATUS_EXPIRED, $unpaid->fresh()->status);
        $b->media()->create(['driver_id' => $d->id, 'kind' => 'closing', 'path' => 'x.jpg', 'mime' => 'image/jpeg', 'size' => 1]);
        $api = $this->asDriver($d);
        $api->postJson("/api/driver/jobs/{$b->code}/status", ['status' => 'closed', 'uncollected_reason' => 'วางบิล'])->assertOk()->assertJsonPath('status', 'completed');

        $done = $this->booking(['driver_id' => $d->id, 'driver_response' => 'accepted', 'status' => Booking::STATUS_COMPLETED]);
        $api->postJson("/api/driver/jobs/{$done->code}/status", ['status' => 'started'])->assertStatus(422);
    }
}
