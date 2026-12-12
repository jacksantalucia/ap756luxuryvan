<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\CashHandover;
use App\Models\Customer;
use App\Models\Driver;
use App\Models\Payment;
use App\Models\Role;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\DriverCash;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VehicleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** The driver collects the balance in cash and hands it over to the company. */
class DriverCashTest extends TestCase
{
    use RefreshDatabase;

    private const PW = 'Correct-Horse-2026';

    private Driver $driver;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleSeeder::class, RoleSeeder::class]);
        Storage::fake('local');
        $this->driver = $this->makeDriver('0812345678');
    }

    private function makeDriver(string $phone): Driver
    {
        $u = User::create(['name' => 'คนขับ', 'email' => "d$phone@t.local", 'phone' => $phone, 'password' => self::PW, 'role_id' => Role::where('key', 'driver')->value('id')]);

        return Driver::create(['name' => "คนขับ $phone", 'phone' => $phone, 'status' => 'active', 'languages' => ['th'], 'vehicle_id' => Vehicle::first()->id, 'plate_no' => 'กข 1', 'user_id' => $u->id])->fresh();
    }

    private function cookie(string $login, string $cookie, array $body)
    {
        $this->flushHeaders();
        $res = $this->postJson($login, $body + ['password' => self::PW])->assertOk();
        $token = collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === $cookie)->getValue();

        return $this->withCredentials()->withUnencryptedCookie($cookie, $token)->withHeader('X-Requested-With', 'XMLHttpRequest');
    }

    private function asDriver(?Driver $d = null)
    {
        return $this->cookie('/api/driver/auth/login', 'ap756_driver', ['phone' => ($d ?? $this->driver)->phone]);
    }

    private function asStaff(string $role)
    {
        $u = User::firstOrCreate(['email' => "$role@t.local"], ['name' => $role, 'password' => self::PW, 'role_id' => Role::where('key', $role)->value('id')]);

        return $this->cookie('/api/admin/auth/login', 'ap756_admin', ['email' => $u->email]);
    }

    /** A trip at the pick-up point: total 10,000, deposit 3,000 paid, 7,000 to collect. */
    private function trip(array $attrs = []): Booking
    {
        $c = Customer::firstOrCreate(['phone' => '0890000000'], ['name' => 'ลูกค้า', 'tags' => []]);

        return Booking::create($attrs + [
            'vehicle_id' => Vehicle::first()->id, 'customer_id' => $c->id, 'customer_name' => $c->name, 'phone' => $c->phone, 'service_type' => 'private', 'rental_type' => 'transfer',
            'pickup_address' => 'A', 'dropoff_address' => 'B', 'pickup_at' => now(), 'passengers' => 2, 'estimated_price' => 10000, 'price_breakdown' => [], 'paid_amount' => 3000,
            'status' => Booking::STATUS_DEPOSIT_PAID, 'driver_id' => $this->driver->id, 'driver_response' => 'accepted', 'trip_status' => 'arrived',
        ])->fresh();
    }

    private function collected(int $total = 10000): Payment
    {
        return app(DriverCash::class)->collect($this->trip(['estimated_price' => $total]), $this->driver, $total - 3000, $total - 3000);
    }

    public function test_driver_collects_the_balance_once(): void
    {
        $b = $this->trip();
        $api = $this->asDriver();
        $api->getJson("/api/driver/jobs/{$b->code}")->assertOk()->assertJsonPath('outstanding', 7000);
        $api->postJson("/api/driver/jobs/{$b->code}/cash", ['amount' => 6000, 'given' => 7000])->assertStatus(422); // not the balance any more
        $api->postJson("/api/driver/jobs/{$b->code}/cash", ['amount' => 7000, 'given' => 6500])->assertStatus(422); // too little
        $api->postJson("/api/driver/jobs/{$b->code}/cash", ['amount' => 7000, 'given' => 8000])->assertCreated()->assertExactJson(['amount' => 7000, 'change' => 1000]);
        $api->postJson("/api/driver/jobs/{$b->code}/cash", ['amount' => 7000, 'given' => 7000])->assertStatus(422); // double tap
        $api->getJson('/api/driver/home')->assertOk()->assertJsonPath('cash_held', 7000);
        $b->refresh();
        $this->assertSame([10000, Booking::STATUS_PAID], [(int) $b->paid_amount, $b->status]);
        // The customer sees it and cannot pay online again.
        $this->getJson("/api/bookings/{$b->code}", ['X-Booking-Key' => $b->access_key])->assertOk()->assertJsonPath('outstanding', 0)->assertJsonPath('payments.0.method', 'cash')->assertJsonPath('payments.0.by_driver', true);
        $this->postJson("/api/bookings/{$b->code}/payments", ['method' => 'card', 'plan' => 'full'], ['X-Booking-Key' => $b->access_key])->assertStatus(409);
    }

    public function test_cash_is_only_for_the_own_running_trip(): void
    {
        $body = ['amount' => 7000, 'given' => 7000];
        $api = $this->asDriver();
        foreach (['started', 'closed', null] as $step) {
            $api->postJson('/api/driver/jobs/'.$this->trip(['trip_status' => $step])->code.'/cash', $body)->assertStatus(422);
        }
        $api->postJson('/api/driver/jobs/'.$this->trip(['status' => Booking::STATUS_CANCELLED])->code.'/cash', $body)->assertStatus(422);
        $other = $this->makeDriver('0822222222');
        $api->postJson('/api/driver/jobs/'.$this->trip(['driver_id' => $other->id])->code.'/cash', $body)->assertNotFound();
        $this->assertSame(0, Payment::count());
    }

    public function test_trip_with_a_balance_needs_a_reason_to_close(): void
    {
        $b = $this->trip(['trip_status' => 'dropped_off']);
        $b->media()->create(['driver_id' => $this->driver->id, 'kind' => 'closing', 'path' => 'x.jpg', 'mime' => 'image/jpeg', 'size' => 1]);
        $api = $this->asDriver();
        $api->postJson("/api/driver/jobs/{$b->code}/status", ['status' => 'closed'])->assertStatus(422);
        $api->postJson("/api/driver/jobs/{$b->code}/status", ['status' => 'closed', 'uncollected_reason' => 'ลูกค้าจะโอนภายหลัง'])->assertOk();
        $staff = $this->asStaff('accountant');
        $staff->getJson('/api/admin/driver-cash')->assertOk()->assertJsonPath('uncollected.0.code', $b->code)->assertJsonPath('uncollected.0.reason', 'ลูกค้าจะโอนภายหลัง');
        $staff->getJson('/api/admin/driver-cash/summary')->assertOk()->assertJsonPath('todo', 1);
        $b->update(['paid_amount' => 10000]); // paid later
        $staff->getJson('/api/admin/driver-cash/summary')->assertOk()->assertJsonPath('todo', 0);
    }

    public function test_handover_by_transfer_is_refused_then_counted(): void
    {
        $this->collected();
        $this->collected(5000);
        $api = $this->asDriver();
        $api->getJson('/api/driver/cash')->assertOk()->assertJsonPath('total', 9000)->assertJsonCount(2, 'items');
        $send = fn (array $x) => $this->asDriver()->post('/api/driver/cash/handover', $x, ['Accept' => 'application/json']);
        $send(['expected' => 9000, 'method' => 'bank_transfer'])->assertStatus(422)->assertJsonValidationErrors('slip');
        $send(['expected' => 7000, 'method' => 'bank_transfer', 'slip' => UploadedFile::fake()->image('s.jpg')])->assertStatus(422);
        $this->assertSame([], Storage::disk('local')->allFiles('cash-slips')); // a refused request leaves no file
        $send(['expected' => 9000, 'method' => 'bank_transfer', 'slip' => UploadedFile::fake()->image('s.jpg')])->assertOk()->assertJsonPath('total', 0)->assertJsonPath('handovers.0.status', 'pending');
        $h = CashHandover::first();

        $staff = $this->asStaff('accountant');
        $staff->get("/api/admin/driver-cash/handovers/{$h->id}/slip")->assertOk();
        $staff->postJson('/api/admin/driver-cash/payments/'.$h->payments()->first()->id.'/void', ['reason' => 'x'])->assertStatus(422); // already on its way
        $staff->postJson("/api/admin/driver-cash/handovers/{$h->id}/review", ['decision' => 'rejected', 'reason' => 'ไม่พบยอดโอน'])->assertOk()->assertJsonPath('drivers.0.total', 9000);

        $send(['expected' => 9000, 'method' => 'cash'])->assertOk();
        $h = CashHandover::latest('id')->first();
        $staff = $this->asStaff('accountant');
        $staff->postJson("/api/admin/driver-cash/handovers/{$h->id}/review", ['decision' => 'received', 'received' => 8900])->assertStatus(422); // short: say why
        $staff->postJson("/api/admin/driver-cash/handovers/{$h->id}/review", ['decision' => 'received', 'received' => 8900, 'reason' => 'ทอนผิด'])->assertOk()->assertJsonPath('drivers', [])->assertJsonPath('history.0.received', 8900);
        $staff->postJson("/api/admin/driver-cash/handovers/{$h->id}/review", ['decision' => 'received', 'received' => 9000])->assertStatus(422); // only once
    }

    public function test_staff_count_cash_at_the_office_and_take_back_mistakes(): void
    {
        $p = $this->collected();
        $q = $this->collected(5000);
        $this->asStaff('sales')->getJson('/api/admin/driver-cash')->assertForbidden();
        $this->asStaff('dispatcher')->getJson('/api/admin/driver-cash')->assertOk();
        $this->asStaff('dispatcher')->postJson("/api/admin/driver-cash/payments/{$p->id}/void", ['reason' => 'x'])->assertForbidden();

        $staff = $this->asStaff('accountant');
        $staff->postJson("/api/admin/driver-cash/payments/{$p->id}/void", ['reason' => 'กดผิดงาน'])->assertOk()->assertJsonPath('drivers.0.total', 2000);
        $b = $p->booking()->first();
        $this->assertSame([3000, Booking::STATUS_DEPOSIT_PAID, Payment::STATUS_VOID], [(int) $b->paid_amount, $b->status, $p->fresh()->status]);
        $staff->postJson("/api/admin/driver-cash/payments/{$p->id}/void", ['reason' => 'ซ้ำ'])->assertStatus(422);

        $url = "/api/admin/driver-cash/drivers/{$this->driver->id}/receive";
        $staff->postJson($url, ['expected' => 2000, 'received' => 1000])->assertStatus(422);
        $this->assertNull($q->fresh()->cash_handover_id); // a refused count changes nothing
        $staff->postJson($url, ['expected' => 2000, 'received' => 2000])->assertOk()->assertJsonPath('drivers', [])->assertJsonPath('history.0.status', 'received');
        $staff->postJson($url, ['expected' => 2000, 'received' => 2000])->assertStatus(422);
    }

    public function test_cash_is_overdue_after_the_next_working_day(): void
    {
        $this->travelTo(Carbon::parse('2027-01-15 18:00', 'Asia/Bangkok')); // Friday
        $this->collected();
        $this->travelTo(Carbon::parse('2027-01-18 20:00', 'Asia/Bangkok')); // Monday
        $this->asDriver()->getJson('/api/driver/cash')->assertOk()->assertJsonPath('overdue', false);
        $this->travelTo(Carbon::parse('2027-01-19 08:00', 'Asia/Bangkok'));
        $this->asDriver()->getJson('/api/driver/cash')->assertOk()->assertJsonPath('overdue', true);
        $this->asStaff('manager')->getJson('/api/admin/driver-cash/summary')->assertOk()->assertJsonPath('todo', 1);
    }
}
