<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Customer;
use App\Models\Driver;
use App\Models\Role;
use App\Models\User;
use App\Models\Vehicle;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VehicleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminPortalTest extends TestCase
{
    use RefreshDatabase;

    private const PW = 'Correct-Horse-2026';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleSeeder::class, RoleSeeder::class]);
    }

    private function staff(string $role, array $extra = []): User
    {
        return User::create($extra + [
            'name' => "Test $role",
            'email' => "$role@test.local",
            'password' => self::PW,
            'role_id' => Role::where('key', $role)->value('id'),
        ]);
    }

    /** Logs in through the real endpoint and returns the session cookie value. */
    private function login(User $u): string
    {
        $res = $this->postJson('/api/admin/auth/login', ['email' => $u->email, 'password' => self::PW])->assertOk();
        $cookie = collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === config('rbac.cookie'));
        $this->assertNotNull($cookie, 'login sets the session cookie');
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertSame('strict', strtolower((string) $cookie->getSameSite()));

        return $cookie->getValue();
    }

    private function as(string $token)
    {
        return $this->withCredentials()->withUnencryptedCookie(config('rbac.cookie'), $token)->withHeader('X-Requested-With', 'XMLHttpRequest');
    }

    private function booking(array $attrs = []): Booking
    {
        $v = Vehicle::where('slug', 'toyota-alphard-40')->first();
        $c = Customer::firstOrCreate(['phone' => '0890000000'], ['name' => 'ลูกค้า ทดสอบ', 'tags' => []]);

        return Booking::create($attrs + [
            'vehicle_id' => $v->id, 'customer_id' => $c->id, 'customer_name' => $c->name, 'phone' => $c->phone,
            'service_type' => 'airport', 'rental_type' => 'transfer', 'pickup_address' => 'A', 'dropoff_address' => 'B',
            'pickup_at' => now()->addDay()->setTime(9, 0), 'passengers' => 2, 'estimated_price' => 4100,
            'price_breakdown' => [['label' => 'base', 'amount' => 4100]], 'status' => Booking::STATUS_PENDING_PAYMENT,
        ]);
    }

    public function test_login_rejects_wrong_password_and_locks_after_five_attempts(): void
    {
        $u = $this->staff('sales');
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/admin/auth/login', ['email' => $u->email, 'password' => 'nope'])->assertStatus(422);
        }
        $this->postJson('/api/admin/auth/login', ['email' => $u->email, 'password' => self::PW])->assertStatus(429);
    }

    public function test_requests_without_session_are_rejected(): void
    {
        $this->getJson('/api/admin/dashboard')->assertStatus(401);
        $this->getJson('/api/admin/auth/me')->assertStatus(401);
    }

    public function test_cookie_writes_need_the_csrf_header(): void
    {
        $token = $this->login($this->staff('it_admin'));
        $this->withCredentials()->withUnencryptedCookie(config('rbac.cookie'), $token)->postJson('/api/admin/auth/logout')->assertStatus(419);
        $this->flushHeaders();
        $this->as($token)->postJson('/api/admin/auth/logout')->assertOk();
        $this->as($token)->getJson('/api/admin/auth/me')->assertStatus(401);
    }

    public function test_rbac_blocks_routes_outside_the_role(): void
    {
        $token = $this->login($this->staff('content_editor'));
        $this->as($token)->getJson('/api/admin/cms/items')->assertOk();
        $this->as($token)->getJson('/api/admin/orders')->assertForbidden();
        $this->as($token)->getJson('/api/admin/finance/summary?from=2026-01-01&to=2026-01-31')->assertForbidden();
        $this->as($token)->getJson('/api/admin/users')->assertForbidden();
    }

    public function test_user_matrix_change_applies_immediately(): void
    {
        $admin = $this->login($this->staff('it_admin'));
        $sales = $this->login($this->staff('sales'));
        $this->as($sales)->getJson('/api/admin/finance/summary?from=2026-01-01&to=2026-01-31')->assertForbidden();

        $role = Role::where('key', 'sales')->first();
        $this->as($admin)->putJson("/api/admin/roles/{$role->id}", ['permissions' => [...$role->permissions, 'finance.view']])->assertOk();
        $this->as($sales)->getJson('/api/admin/finance/summary?from=2026-01-01&to=2026-01-31')->assertOk();

        // The super-admin role cannot be stripped.
        $it = Role::where('key', 'it_admin')->first();
        $this->as($admin)->putJson("/api/admin/roles/{$it->id}", ['permissions' => ['dashboard.view']])->assertStatus(422);
    }

    public function test_new_user_must_change_temporary_password_first(): void
    {
        $admin = $this->login($this->staff('it_admin'));
        $res = $this->as($admin)->postJson('/api/admin/users', ['name' => 'New', 'email' => 'new@test.local', 'role_id' => Role::where('key', 'sales')->value('id')])->assertCreated();
        $temp = $res->json('temporary_password');

        $login = $this->postJson('/api/admin/auth/login', ['email' => 'new@test.local', 'password' => $temp])->assertOk();
        $token = collect($login->headers->getCookies())->first(fn ($c) => $c->getName() === config('rbac.cookie'))->getValue();
        $this->as($token)->getJson('/api/admin/dashboard')->assertForbidden()->assertJson(['code' => 'password_change_required']);
        $this->as($token)->postJson('/api/admin/auth/password', ['current_password' => $temp, 'password' => 'BrandNewPass99', 'password_confirmation' => 'BrandNewPass99'])->assertOk();
        $this->as($token)->getJson('/api/admin/dashboard')->assertOk();
    }

    public function test_price_confirmation_updates_total_and_payment_status(): void
    {
        $token = $this->login($this->staff('sales'));
        $b = $this->booking(['status' => Booking::STATUS_PAID, 'paid_amount' => 4100]);

        $this->as($token)->postJson("/api/admin/orders/{$b->code}/review", ['adjustments' => [['label' => 'ค่ารอ', 'amount' => 500]]])
            ->assertOk()
            ->assertJsonPath('order.total', 4600)
            ->assertJsonPath('order.outstanding', 500)
            ->assertJsonPath('order.status', Booking::STATUS_DEPOSIT_PAID)
            ->assertJsonPath('order.price_status', 'confirmed');

        // The customer-facing booking shows the confirmed price.
        $this->getJson("/api/bookings/{$b->code}", ['X-Booking-Key' => $b->access_key])->assertJsonPath('estimated_price', 4600)->assertJsonPath('price_confirmed', true);

        // A price below what was already paid is refused.
        $this->as($token)->postJson("/api/admin/orders/{$b->code}/review", ['adjustments' => [['label' => 'ลด', 'amount' => -1000]]])->assertStatus(422);
    }

    public function test_staff_can_type_the_net_price_directly(): void
    {
        $token = $this->login($this->staff('sales'));
        $b = $this->booking();
        $override = Booking::PRICE_OVERRIDE_LABEL;

        $this->as($token)->postJson("/api/admin/orders/{$b->code}/review", ['adjustments' => [['label' => 'ค่ารอ', 'amount' => 500]], 'final_price' => 5000])
            ->assertOk()->assertJsonPath('order.total', 5000);
        $this->assertSame([['label' => 'ค่ารอ', 'amount' => 500], ['label' => $override, 'amount' => 400]], $b->fresh()->price_adjustments);

        // Editing again replaces the override line instead of stacking another one.
        $this->as($token)->postJson("/api/admin/orders/{$b->code}/review", ['adjustments' => $b->fresh()->price_adjustments, 'final_price' => 3900])
            ->assertOk()->assertJsonPath('order.total', 3900);
        $this->assertSame([['label' => 'ค่ารอ', 'amount' => 500], ['label' => $override, 'amount' => -700]], $b->fresh()->price_adjustments);

        // Same as the computed total → no override line.
        $this->as($token)->postJson("/api/admin/orders/{$b->code}/review", ['adjustments' => [['label' => 'ค่ารอ', 'amount' => 500]], 'final_price' => 4600])
            ->assertOk()->assertJsonPath('order.total', 4600);
        $this->assertCount(1, $b->fresh()->price_adjustments);
    }

    public function test_dispatch_detects_overlapping_trips(): void
    {
        $token = $this->login($this->staff('dispatcher'));
        $driver = Driver::create(['name' => 'คนขับ', 'phone' => '0811111111', 'status' => 'active', 'languages' => ['th']]);
        $first = $this->booking();
        $second = $this->booking(['pickup_at' => $first->pickup_at->copy()->addMinutes(30), 'phone' => '0890000001']);

        $this->as($token)->postJson("/api/admin/dispatch/{$first->code}/assign", ['driver_id' => $driver->id])->assertOk();
        $this->as($token)->postJson("/api/admin/dispatch/{$second->code}/assign", ['driver_id' => $driver->id])->assertStatus(409)->assertJson(['code' => 'conflict']);
        $this->as($token)->postJson("/api/admin/dispatch/{$second->code}/assign", ['driver_id' => $driver->id, 'force' => true])->assertOk();

        $suggest = $this->as($token)->getJson("/api/admin/dispatch/{$first->code}/suggest")->assertOk()->json('suggestions');
        $this->assertTrue($suggest[0]['current']);
    }

    private function newVehicle(array $extra = []): array
    {
        return $extra + [
            'brand' => 'Hyundai', 'model' => 'Staria Lounge', 'luggage' => 4, 'color' => '#8a8d93', 'body_style' => 'mpv',
            'base_fare' => 2500, 'included_km' => 20, 'price_per_km' => 20, 'hourly_rate' => 950, 'min_hours' => 4, 'daily_rate' => 6900,
            'seats' => 7, 'layout_source' => 'auto',
        ];
    }

    public function test_cms_can_add_a_vehicle_that_shows_on_the_site_and_in_quotes(): void
    {
        $token = $this->login($this->staff('content_editor'));
        $res = $this->as($token)->postJson('/api/admin/cms/vehicles', $this->newVehicle())->assertCreated();
        $this->assertSame('hyundai-staria-lounge', $res->json('slug'));
        $this->assertSame(7, $res->json('seats'));

        $v = Vehicle::where('slug', 'hyundai-staria-lounge')->first();
        $this->assertSame(7, \App\Services\SeatLayout::count($v->seat_layout));
        $this->assertSame(['front', 'driver'], array_column($v->seat_layout[0], 't')); // driver on the right

        $this->getJson('/api/vehicles')->assertOk()->assertJsonFragment(['slug' => 'hyundai-staria-lounge', 'body_style' => 'mpv']);
        $this->getJson('/api/vehicles/hyundai-staria-lounge')->assertOk()->assertJsonPath('seats', 7);
        $quotes = $this->postJson('/api/quote', ['service_type' => 'private', 'rental_type' => 'hourly', 'pickup_at' => now()->addDay()->setTime(10, 0)->toIso8601String(),
            'return_at' => now()->addDay()->setTime(15, 0)->toIso8601String(), 'passengers' => 2])->assertOk()->json('quotes');
        $this->assertContains('hyundai-staria-lounge', array_column($quotes, 'vehicle'));

        // Same name again → unique slug; copying a layout takes its seat count.
        $copy = $this->as($token)->postJson('/api/admin/cms/vehicles', $this->newVehicle(['layout_source' => 'mercedes-benz-sprinter']))->assertCreated();
        $this->assertSame('hyundai-staria-lounge-2', $copy->json('slug'));
        $this->assertSame(10, $copy->json('seats'));
    }

    public function test_vehicle_with_bookings_cannot_be_deleted_but_new_one_can(): void
    {
        $token = $this->login($this->staff('content_editor'));
        $this->booking();
        $alphard = Vehicle::where('slug', 'toyota-alphard-40')->first();
        $this->as($token)->deleteJson("/api/admin/cms/vehicles/{$alphard->id}")->assertStatus(422);

        $id = $this->as($token)->postJson('/api/admin/cms/vehicles', $this->newVehicle())->assertCreated()->json('id');
        $this->as($token)->deleteJson("/api/admin/cms/vehicles/{$id}")->assertOk();
        $this->assertDatabaseMissing('vehicles', ['id' => $id]);
    }

    public function test_adding_vehicles_needs_cms_permission(): void
    {
        $token = $this->login($this->staff('sales'));
        $this->as($token)->postJson('/api/admin/cms/vehicles', $this->newVehicle())->assertForbidden();
    }

    public function test_finance_exports_all_formats(): void
    {
        $token = $this->login($this->staff('accountant'));
        foreach (['csv' => 'text/csv', 'xlsx' => 'spreadsheetml', 'pdf' => 'application/pdf'] as $fmt => $type) {
            $res = $this->as($token)->get("/api/admin/finance/export?type=revenue&format=$fmt&from=2026-01-01&to=2026-01-31");
            $res->assertOk();
            $this->assertStringContainsString($type, $res->headers->get('Content-Type'));
        }
        $this->assertDatabaseHas('activity_logs', ['action' => 'finance.exported']);
    }

    public function test_strangers_cannot_tell_which_records_exist(): void
    {
        $b = $this->booking();
        $this->getJson("/api/admin/orders/{$b->code}")->assertUnauthorized();
        $this->getJson('/api/admin/orders/APWBNOPE99')->assertUnauthorized();
        $this->getJson('/api/driver/media/999999')->assertUnauthorized();
        // Signed in without the permission: refused before the record is looked up.
        $t = $this->login($this->staff('content_editor'));
        $this->as($t)->getJson('/api/admin/orders/APWBNOPE99')->assertForbidden();
    }

    public function test_odd_filters_and_ids_do_not_crash(): void
    {
        $t = $this->login($this->staff('it_admin'));
        foreach (['orders?q[]=1', 'customers?q[]=1', 'it/audit?action[]=x'] as $url) {
            $this->as($t)->getJson("/api/admin/$url")->assertStatus(422);
        }
        $this->flushHeaders();
        $this->postJson('/api/bookings', ['phone' => ['x']])->assertStatus(422);
        $this->postJson('/api/agents/apply', ['phone' => ['x']])->assertStatus(422);
        // Last: a refused query ends the database transaction the tests run in.
        $this->as($t)->getJson('/api/admin/customers/99999999999999999999')->assertNotFound()->assertJson(['message' => 'ไม่พบข้อมูลที่ต้องการ']);
    }

    public function test_customers_added_by_staff_match_their_website_bookings(): void
    {
        $t = $this->login($this->staff('sales'));
        $id = $this->as($t)->postJson('/api/admin/customers', ['name' => 'บริษัท ก', 'phone' => '+66 85 111 2222', 'tier' => 'corporate'])->assertCreated()->json('customer.id');
        $this->assertSame($id, Customer::fromBooking('บริษัท ก', '0851112222')->id);
    }

    public function test_vat_of_an_approved_expense_cannot_exceed_it(): void
    {
        $e = \App\Models\Expense::create(['spent_on' => now()->toDateString(), 'category' => 'fuel', 'status' => 'pending', 'from_driver' => true, 'description' => 'น้ำมัน', 'amount' => 1000, 'vat_amount' => 0, 'withholding_tax' => 0]);
        $t = $this->login($this->staff('accountant'));
        $this->as($t)->postJson("/api/admin/expenses/{$e->id}/review", ['decision' => 'approved', 'vat_amount' => 1001])->assertStatus(422);
        $this->as($t)->postJson("/api/admin/expenses/{$e->id}/review", ['decision' => 'approved', 'vat_amount' => 65])->assertOk();
    }

    public function test_times_stay_thai_on_a_database_server_set_to_utc(): void
    {
        putenv('PGTZ=UTC'); // what a connection would get from such a server
        try {
            config(['database.connections.utc_server' => config('database.connections.pgsql')]);
            $read = \Illuminate\Support\Facades\DB::connection('utc_server')->selectOne("select '2027-01-10 10:00:00'::timestamptz as at")->at;
            $this->assertSame('2027-01-10T10:00:00+07:00', \Illuminate\Support\Carbon::parse($read)->toIso8601String());
        } finally {
            putenv('PGTZ');
            \Illuminate\Support\Facades\DB::purge('utc_server');
        }
    }

    public function test_times_sent_in_utc_are_kept_as_thai_time(): void
    {
        // An announcement from midnight to midnight Thai time, the way the browser sends it.
        $t = $this->login($this->staff('content_editor'));
        $item = ['type' => 'announcement', 'title' => 'ปีใหม่', 'is_published' => true, 'sort' => 0, 'starts_at' => '2026-12-30T17:00:00.000Z', 'ends_at' => '2027-01-02T17:00:00.000Z'];
        $id = $this->as($t)->postJson('/api/admin/cms/items', $item)->assertCreated()->assertJsonPath('starts_at', '2026-12-31T00:00:00+07:00')->json('id');
        $this->as($t)->putJson("/api/admin/cms/items/$id", $item)->assertOk()->assertJsonPath('ends_at', '2027-01-03T00:00:00+07:00');
        $this->assertSame('2026-12-31 00:00', \App\Models\CmsItem::find($id)->starts_at->format('Y-m-d H:i'));

        // A booking whose pick-up time comes with another offset: 16:00 UTC is 23:00 in Thailand (night surcharge).
        $this->flushHeaders();
        $trip = ['vehicle' => 'toyota-alphard-40', 'service_type' => 'private', 'rental_type' => 'transfer', 'passengers' => 2, 'customer_name' => 'ทดสอบ', 'phone' => '0890000000', 'pickup_address' => 'A', 'dropoff_address' => 'B'];
        $at = now()->addDays(3)->setTime(23, 0);
        $res = $this->postJson('/api/bookings', $trip + ['pickup_at' => $at->copy()->utc()->toIso8601ZuluString()])->assertCreated();
        $utc = Booking::where('phone', '0890000000')->latest('id')->first();
        $this->assertSame($at->format('Y-m-d H:i'), $utc->pickup_at->format('Y-m-d H:i'));
        $this->postJson('/api/bookings', $trip + ['pickup_at' => $at->toIso8601String()])->assertCreated();
        $this->assertSame(Booking::latest('id')->first()->estimated_price, $utc->estimated_price);
    }
}
