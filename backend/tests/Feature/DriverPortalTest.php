<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Customer;
use App\Models\Driver;
use App\Models\Expense;
use App\Models\Role;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\WorkDay;
use App\Services\FinanceReport;
use App\Services\JobOffers;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VehicleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DriverPortalTest extends TestCase
{
    use RefreshDatabase;

    private const PW = 'Admin-Pass-2026';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleSeeder::class, RoleSeeder::class]);
        Storage::fake('local');
    }

    private function cookieFrom($res, string $name): string
    {
        return collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === $name)->getValue();
    }

    private function adminToken(string $role = 'it_admin'): string
    {
        User::firstOrCreate(['email' => "$role@t.local"], ['name' => 'Admin', 'password' => self::PW, 'role_id' => Role::where('key', $role)->value('id')]);
        $this->flushHeaders();

        return $this->cookieFrom($this->postJson('/api/admin/auth/login', ['email' => "$role@t.local", 'password' => self::PW])->assertOk(), config('rbac.cookie'));
    }

    private function asAdmin(string $t)
    {
        return $this->withCredentials()->withUnencryptedCookie(config('rbac.cookie'), $t)->withHeader('X-Requested-With', 'XMLHttpRequest');
    }

    private function asDriver(string $t)
    {
        return $this->withCredentials()->withUnencryptedCookie('ap756_driver', $t)->withHeader('X-Requested-With', 'XMLHttpRequest');
    }

    /** Creates a driver with a portal account (password already changed) and returns [driver, token]. */
    private function driverWithAccount(string $phone = '0812345678', string $name = 'สมศักดิ์'): array
    {
        $admin = $this->adminToken('manager');
        $driver = Driver::create(['name' => $name, 'phone' => $phone, 'status' => 'active', 'languages' => ['th'], 'vehicle_id' => Vehicle::first()->id, 'plate_no' => 'กข 1234']);
        $temp = $this->asAdmin($admin)->postJson("/api/admin/drivers/{$driver->id}/account")->assertOk()->json('temporary_password');
        $this->flushHeaders();

        $login = $this->postJson('/api/driver/auth/login', ['phone' => '081-234-'.substr($phone, -4), 'password' => $temp])->assertOk()->assertJsonPath('must_change_password', true);
        $token = $this->cookieFrom($login, 'ap756_driver');
        $this->asDriver($token)->getJson('/api/driver/home')->assertForbidden()->assertJson(['code' => 'password_change_required']);
        $this->asDriver($token)->postJson('/api/driver/auth/password', ['current_password' => $temp, 'password' => 'Drive2026ok', 'password_confirmation' => 'Drive2026ok'])->assertOk();
        $this->flushHeaders();

        return [$driver->fresh(), $token];
    }

    private function booking(array $attrs = []): Booking
    {
        $c = Customer::firstOrCreate(['phone' => '0899999999'], ['name' => 'คุณวิภา', 'tags' => []]);

        return Booking::create($attrs + [
            'vehicle_id' => Vehicle::first()->id, 'customer_id' => $c->id, 'customer_name' => $c->name, 'phone' => $c->phone,
            'service_type' => 'private', 'rental_type' => 'transfer', 'pickup_address' => 'โรงแรมสยาม', 'dropoff_address' => 'พัทยา',
            'pickup_at' => now()->addHour(), 'passengers' => 4, 'distance_km' => 147, 'estimated_price' => 5000,
            'price_breakdown' => [], 'status' => Booking::STATUS_CONFIRMED,
        ]);
    }

    public function test_tokens_are_bound_to_their_portal(): void
    {
        [, $driverToken] = $this->driverWithAccount();
        // Driver token cannot reach the back office, even sent as the admin cookie or a bearer token.
        $this->withCredentials()->withUnencryptedCookie(config('rbac.cookie'), $driverToken)->getJson('/api/admin/auth/me')->assertUnauthorized();
        $this->withToken($driverToken)->getJson('/api/admin/auth/me')->assertUnauthorized();

        $adminToken = $this->adminToken();
        $this->flushHeaders();
        $this->asDriver($adminToken)->getJson('/api/driver/home')->assertUnauthorized();

        // Driver accounts cannot sign in to the back office.
        $this->postJson('/api/admin/auth/login', ['email' => 'driver-1@drivers.ap756.local', 'password' => 'Drive2026ok'])->assertStatus(422);
    }

    public function test_driver_only_sees_own_jobs_and_accepts_offer(): void
    {
        $this->travelTo(now('Asia/Bangkok')->setTime(10, 0)); // "in an hour" must still be today
        [$driver, $token] = $this->driverWithAccount();
        $other = Driver::create(['name' => 'อื่น', 'phone' => '0800000001', 'status' => 'active', 'languages' => ['th']]);
        $mine = $this->booking();
        $theirs = $this->booking(['phone' => '0899999998']);
        app(JobOffers::class)->offer($mine, $driver);
        app(JobOffers::class)->offer($theirs, $other);
        $this->assertSame('pending', $mine->fresh()->driver_response);
        $this->assertSame('accepted', $theirs->fresh()->driver_response); // no portal account → accepted

        $home = $this->asDriver($token)->getJson('/api/driver/home')->assertOk();
        $this->assertCount(1, $home->json('offers'));
        $this->asDriver($token)->getJson("/api/driver/jobs/{$theirs->code}")->assertNotFound();
        $this->asDriver($token)->getJson("/api/driver/jobs/{$mine->code}")->assertOk()->assertJsonPath('phone', '0899999999');

        $this->asDriver($token)->postJson("/api/driver/jobs/{$mine->code}/respond", ['accept' => true])->assertOk();
        $this->assertSame('accepted', $mine->fresh()->driver_response);
        $this->assertCount(1, $this->asDriver($token)->getJson('/api/driver/home')->json('today'));
    }

    public function test_declined_and_expired_offers_go_back_to_dispatch(): void
    {
        [$driver, $token] = $this->driverWithAccount();
        $a = $this->booking();
        $b = $this->booking(['phone' => '0899999997']);
        app(JobOffers::class)->offer($a, $driver);
        app(JobOffers::class)->offer($b, $driver);

        $this->asDriver($token)->postJson("/api/driver/jobs/{$a->code}/respond", ['accept' => false])->assertOk();
        $a->refresh();
        $this->assertNull($a->driver_id);
        $this->assertSame('declined', $a->driver_response);
        $this->assertContains($driver->id, $a->declined_driver_ids);

        $b->update(['offer_expires_at' => now()->subMinute()]);
        $this->assertSame(1, app(JobOffers::class)->expireStale());
        $this->assertNull($b->fresh()->driver_id);
        $this->assertSame('expired', $b->fresh()->driver_response);
    }

    public function test_trip_steps_are_in_order_and_closing_completes_the_booking(): void
    {
        [$driver, $token] = $this->driverWithAccount();
        $job = $this->booking();
        app(JobOffers::class)->offer($job, $driver);
        $api = fn () => $this->asDriver($token);

        $api()->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'started'])->assertStatus(422); // not accepted yet
        $api()->postJson("/api/driver/jobs/{$job->code}/respond", ['accept' => true])->assertOk();
        $api()->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'arrived'])->assertStatus(422); // skipped a step
        $api()->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'started', 'lat' => 13.74, 'lng' => 100.53])->assertOk();
        // Every step needs its photos first (no odometer, no signature).
        $api()->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'arrived'])->assertStatus(422)->assertJsonPath('message', 'กรุณาถ่ายรูปก่อน: เกจน้ำมัน, จุดรับ (ถึงจุดรับ)');
        $this->photos($token, $job, ['fuel', 'arrival']);
        $api()->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'arrived'])->assertOk();
        $this->photos($token, $job, ['pickup', 'luggage']);
        $api()->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'picked_up'])->assertOk();
        $this->photos($token, $job, ['dropoff', 'destination']); // the stopover photo is optional
        $api()->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'dropped_off'])->assertOk();
        $this->photos($token, $job, ['closing']);
        $api()->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'closed', 'uncollected_reason' => 'วางบิล'])->assertOk()->assertJsonPath('trip_status', 'closed');

        $job->refresh();
        $this->assertSame(Booking::STATUS_COMPLETED, $job->status);
        $this->assertNull($job->odometer_start);
        $this->assertNull($job->odometer_end);
        $this->assertSame(5, $job->tripEvents()->count());
        $this->assertSame(7, $job->media()->count());
    }

    /** Uploads one photo of each kind for the job's current step. */
    private function photos(string $token, Booking $job, array $kinds): void
    {
        foreach ($kinds as $k) {
            $this->asDriver($token)->post("/api/driver/jobs/{$job->code}/media", ['kind' => $k, 'file' => UploadedFile::fake()->image("{$k}.jpg", 400, 300)], ['Accept' => 'application/json'])->assertCreated();
        }
    }

    public function test_media_upload_accepts_images_only_and_is_private(): void
    {
        [$driver, $token] = $this->driverWithAccount();
        $job = $this->booking();
        app(JobOffers::class)->offer($job, $driver);
        $this->asDriver($token)->postJson("/api/driver/jobs/{$job->code}/respond", ['accept' => true]);
        $this->asDriver($token)->post("/api/driver/jobs/{$job->code}/media", ['kind' => 'fuel', 'file' => UploadedFile::fake()->image('fuel.jpg')], ['Accept' => 'application/json'])->assertStatus(422); // not started
        $this->asDriver($token)->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'started'])->assertOk();

        $this->asDriver($token)->post("/api/driver/jobs/{$job->code}/media", ['kind' => 'fuel', 'file' => UploadedFile::fake()->create('x.pdf', 10, 'application/pdf')], ['Accept' => 'application/json'])->assertStatus(422);
        $this->asDriver($token)->post("/api/driver/jobs/{$job->code}/media", ['kind' => 'closing', 'file' => UploadedFile::fake()->image('c.jpg')], ['Accept' => 'application/json'])->assertStatus(422); // later step
        $this->asDriver($token)->post("/api/driver/jobs/{$job->code}/media", ['kind' => 'fuel', 'file' => UploadedFile::fake()->image('old.jpg')], ['Accept' => 'application/json'])->assertCreated();
        $ok = $this->asDriver($token)->post("/api/driver/jobs/{$job->code}/media", ['kind' => 'fuel', 'file' => UploadedFile::fake()->image('fuel.jpg', 800, 600), 'lat' => 13.7, 'lng' => 100.5], ['Accept' => 'application/json'])->assertCreated();
        $this->assertSame(1, $job->media()->count()); // the retake replaced the first photo
        $id = $ok->json('id');
        $this->asDriver($token)->get("/api/driver/media/{$id}")->assertOk();
        // Without the driver's cookie the file is not served.
        $this->flushHeaders();
        $this->unencryptedCookies = [];
        $this->withCredentials = false;
        $this->getJson("/api/driver/media/{$id}")->assertUnauthorized();

        $admin = $this->adminToken();
        $this->asAdmin($admin)->get("/api/admin/orders/{$job->code}/media/{$id}")->assertOk();
    }

    public function test_work_time_runs_from_pickup_time_to_closing_and_ot_after_10_hours(): void
    {
        [$driver, $token] = $this->driverWithAccount();
        $this->travelTo(now('Asia/Bangkok')->setTime(21, 0));
        // Customer pick-up at 09:40; the driver closes the job at 21:00 → 11:20 worked.
        $job = $this->booking(['driver_id' => $driver->id, 'driver_response' => 'accepted', 'pickup_at' => now()->setTime(9, 40)]); // 147 km → allowance
        $this->asDriver($token)->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'started'])->assertOk();
        $day = WorkDay::first();
        $this->assertTrue($day->clock_in->eq($job->pickup_at)); // starts at the pick-up time, not when the driver set off
        $this->assertNull($day->clock_out);
        $this->assertSame('open', $day->status);

        $job->update(['trip_status' => 'dropped_off']);
        $this->photos($token, $job, ['closing']);
        $this->asDriver($token)->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'closed', 'uncollected_reason' => 'วางบิล'])->assertOk();

        $res = $this->asDriver($token)->getJson('/api/driver/time')->assertOk();
        $this->assertSame(600, $res->json('today.regular_minutes')); // first 10 hours
        $this->assertSame(80, $res->json('today.ot_minutes'));       // 11:20 − 10:00
        $this->assertSame(200, $res->json('today.ot_amount'));       // 1.33 h × ฿150
        $this->assertSame(200, $res->json('today.allowance'));
        $this->assertSame('pending', $res->json('today.status'));
        $this->asDriver($token)->postJson('/api/driver/time/clock-out')->assertNotFound(); // no manual clocking any more

        $this->flushHeaders();
        $admin = $this->adminToken('manager');
        $this->asAdmin($admin)->postJson("/api/admin/work-days/{$day->id}/review", ['decision' => 'approved'])->assertOk();
        $this->assertDatabaseHas('expenses', ['category' => 'salary', 'amount' => 400, 'driver_id' => $driver->id, 'status' => 'approved']);
    }

    public function test_driver_expenses_wait_for_approval_before_counting_in_reports(): void
    {
        [$driver, $token] = $this->driverWithAccount();
        $this->asDriver($token)->post('/api/driver/expenses', ['category' => 'fuel', 'amount' => 1820, 'liters' => 52.4, 'odometer' => 48215, 'receipt' => UploadedFile::fake()->image('r.jpg')], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('pending', 1);
        $e = Expense::first();
        $this->assertTrue($e->from_driver);
        $today = now()->toDateString();
        $this->assertSame(0, (new FinanceReport($today, $today))->summary()['expenses']);

        $this->flushHeaders();
        $admin = $this->adminToken('accountant');
        $this->asAdmin($admin)->get("/api/admin/expenses/{$e->id}/receipt")->assertOk();
        $this->asAdmin($admin)->postJson("/api/admin/expenses/{$e->id}/review", ['decision' => 'approved'])->assertOk();
        $this->assertSame(1820, (new FinanceReport($today, $today))->summary()['expenses']);
    }

    public function test_login_by_phone_locks_after_five_failures(): void
    {
        $this->driverWithAccount();
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/driver/auth/login', ['phone' => '0812345678', 'password' => 'wrong'])->assertStatus(422);
        }
        $this->postJson('/api/driver/auth/login', ['phone' => '0812345678', 'password' => 'Drive2026ok'])->assertStatus(429);
    }

    public function test_the_office_ending_a_running_trip_ends_the_work_day(): void
    {
        [$driver, $token] = $this->driverWithAccount();
        $this->travelTo(now('Asia/Bangkok')->setTime(14, 0));
        $first = $this->booking(['driver_id' => $driver->id, 'driver_response' => 'accepted', 'pickup_at' => now()->setTime(9, 0), 'distance_km' => 20]);
        $second = $this->booking(['driver_id' => $driver->id, 'driver_response' => 'accepted', 'pickup_at' => now()->setTime(13, 0), 'distance_km' => 20]);
        foreach ([$first, $second] as $job) {
            $this->asDriver($token)->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'started'])->assertOk();
        }
        $this->flushHeaders();
        $admin = $this->adminToken('manager');

        // The first is cancelled on the way: the other one is still running, so the day stays open.
        $this->asAdmin($admin)->postJson("/api/admin/orders/{$first->code}/status", ['status' => 'cancelled', 'reason' => 'ลูกค้ายกเลิก'])->assertOk();
        $this->assertSame('open', WorkDay::first()->status);

        // The office completes the other: the cancelled trip must not keep the day open.
        $this->asAdmin($admin)->postJson("/api/admin/orders/{$second->code}/status", ['status' => 'completed'])->assertOk();
        $day = WorkDay::first();
        $this->assertNotNull($day->clock_out);
        $this->assertSame(300, $day->regular_minutes); // 09:00–14:00
        $this->assertNotSame('open', $day->status);
    }

    public function test_a_trip_given_to_another_driver_ends_the_first_drivers_day(): void
    {
        [$driver, $token] = $this->driverWithAccount();
        $this->travelTo(now('Asia/Bangkok')->setTime(14, 0));
        $job = $this->booking(['driver_id' => $driver->id, 'driver_response' => 'accepted', 'pickup_at' => now()->setTime(12, 0), 'distance_km' => 20]);
        $this->asDriver($token)->postJson("/api/driver/jobs/{$job->code}/status", ['status' => 'started'])->assertOk();
        $this->flushHeaders();
        $other = Driver::create(['name' => 'คนใหม่', 'phone' => '0877777777', 'status' => 'active', 'languages' => []]);
        $this->asAdmin($this->adminToken('manager'))->postJson("/api/admin/dispatch/{$job->code}/assign", ['driver_id' => $other->id])->assertOk();

        $this->assertSame(120, WorkDay::where('driver_id', $driver->id)->first()->regular_minutes);
        $this->assertSame($other->id, $job->fresh()->driver_id);
    }

    public function test_phone_numbers_are_saved_the_way_drivers_sign_in(): void
    {
        [$driver] = $this->driverWithAccount();
        $admin = $this->adminToken('manager');
        $new = ['name' => 'คนขับใหม่', 'phone' => '+66 86 222 3333', 'status' => 'active', 'languages' => []];
        $id = $this->asAdmin($admin)->postJson('/api/admin/drivers', $new)->assertCreated()->assertJsonPath('driver.phone', '0862223333')->json('driver.id');
        $temp = $this->asAdmin($admin)->postJson("/api/admin/drivers/{$id}/account")->assertOk()->json('temporary_password');

        // A second account may not take over the number of another one.
        $this->asAdmin($admin)->putJson("/api/admin/drivers/{$id}", ['phone' => $driver->phone] + $new)->assertStatus(422);
        $this->flushHeaders();
        $this->postJson('/api/driver/auth/login', ['phone' => '086-222-3333', 'password' => $temp])->assertOk();
    }

    public function test_photo_time_is_thai_time(): void
    {
        [$driver, $token] = $this->driverWithAccount();
        $job = $this->booking(['driver_id' => $driver->id, 'driver_response' => 'accepted', 'trip_status' => 'started']);
        $at = now()->subMinute()->startOfSecond();
        $this->asDriver($token)->post("/api/driver/jobs/{$job->code}/media", ['kind' => 'fuel', 'file' => UploadedFile::fake()->image('p.jpg', 800, 600), 'taken_at' => $at->copy()->utc()->toIso8601ZuluString()], ['Accept' => 'application/json'])->assertSuccessful();
        $this->assertTrue(\App\Models\TripMedia::first()->taken_at->eq($at));
    }
}
