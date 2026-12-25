<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Driver\AuthController as DriverAuthController;
use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\Driver;
use App\Models\Role;
use App\Models\User;
use App\Models\WorkDay;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DriverController extends Controller
{
    public function index(Request $request)
    {
        $q = Driver::with('vehicle:id,brand,model', 'user:id,is_active,must_change_password,last_login_at')->orderByRaw("case status when 'active' then 0 when 'off' then 1 else 2 end")->orderBy('name');
        if ($s = trim((string) $request->query('q'))) {
            $q->where(fn ($w) => $w->where('name', 'ilike', "%$s%")->orWhere('nickname', 'ilike', "%$s%")->orWhere('phone', 'like', "%$s%")->orWhere('plate_no', 'ilike', "%$s%"));
        }
        if ($st = $request->query('status')) {
            $q->where('status', $st);
        }
        $drivers = $q->get();
        $ids = $drivers->pluck('id');
        $today = Booking::whereIn('driver_id', $ids)->whereIn('status', Booking::ACTIVE_STATUSES)->whereBetween('pickup_at', [now()->startOfDay(), now()->endOfDay()])->selectRaw('driver_id, count(*) n')->groupBy('driver_id')->pluck('n', 'driver_id');
        $upcoming = Booking::whereIn('driver_id', $ids)->whereIn('status', Booking::ACTIVE_STATUSES)->where('pickup_at', '>=', now())->selectRaw('driver_id, count(*) n')->groupBy('driver_id')->pluck('n', 'driver_id');
        $clock = WorkDay::whereIn('driver_id', $ids)->where('work_date', now(config('app.timezone'))->toDateString())->get()->keyBy('driver_id');
        $done30 = Booking::whereIn('driver_id', $ids)->where('status', Booking::STATUS_COMPLETED)->where('pickup_at', '>=', now()->subDays(30))->selectRaw('driver_id, count(*) n')->groupBy('driver_id')->pluck('n', 'driver_id');

        return response()->json([
            'data' => $drivers->map(fn (Driver $d) => $d->toAdminArray() + [
                'trips_today' => (int) ($today[$d->id] ?? 0),
                'trips_upcoming' => (int) ($upcoming[$d->id] ?? 0),
                'trips_done_30d' => (int) ($done30[$d->id] ?? 0),
                'clock_in' => $clock->get($d->id)?->clock_in?->toIso8601String(),
                'clock_out' => $clock->get($d->id)?->clock_out?->toIso8601String(),
            ]),
            'vehicles' => \App\Models\Vehicle::where('is_active', true)->orderBy('sort')->get(['id', 'brand', 'model'])->map(fn ($v) => ['id' => $v->id, 'name' => $v->name]),
        ]);
    }

    public function show(Driver $driver)
    {
        $trips = Booking::with('vehicle:id,brand,model,slug', 'customer:id,tier')->where('driver_id', $driver->id)->latest('pickup_at')->limit(50)->get();

        return response()->json(['driver' => $driver->load('vehicle')->toAdminArray(), 'trips' => $trips->map->toAdminArray()]);
    }

    private function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'nickname' => ['nullable', 'string', 'max:40'],
            'phone' => ['required', 'string', 'regex:/^(0\d{8,9}|\+\d{8,15})$/'],
            'line_id' => ['nullable', 'string', 'max:64'],
            'license_no' => ['nullable', 'string', 'max:40'],
            'license_expiry' => ['nullable', 'date'],
            'vehicle_id' => ['nullable', 'exists:vehicles,id'],
            'plate_no' => ['nullable', 'string', 'max:20'],
            'status' => ['required', Rule::in(Driver::STATUSES)],
            'languages' => ['array'],
            'languages.*' => ['string', Rule::in(['th', 'en', 'zh', 'ja', 'ko', 'ru'])],
            'rating' => ['nullable', 'numeric', 'between:1,5'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /** "+66 86 222 3333" is stored as 0862223333: the form drivers sign in with. */
    private function plainPhone(Request $request): void
    {
        $phone = $request->input('phone');
        $request->merge(['phone' => is_string($phone) ? DriverAuthController::normalizePhone($phone) : null]);
    }

    /** Drivers sign in with their phone number, so two portal accounts can never share one. */
    private function guardPortalPhone(Driver $driver, string $phone): void
    {
        $taken = Driver::where('phone', $phone)->where('id', '!=', $driver->id)->whereNotNull('user_id')->exists();
        abort_if($taken, 422, "เบอร์ {$phone} ถูกใช้กับบัญชีคนขับคนอื่นแล้ว กรุณาแก้เบอร์โทรก่อน");
    }

    public function store(Request $request)
    {
        $this->plainPhone($request);
        $driver = Driver::create($request->validate($this->rules()));
        ActivityLog::record('driver.created', $driver, "เพิ่มคนขับ {$driver->name}");

        return response()->json(['driver' => $driver->load('vehicle')->toAdminArray()], 201);
    }

    public function update(Request $request, Driver $driver)
    {
        $this->plainPhone($request);
        $data = $request->validate($this->rules());
        if ($driver->user_id) {
            $this->guardPortalPhone($driver, $data['phone']);
        }
        if ($data['status'] === 'inactive' && $driver->status !== 'inactive') {
            $this->guardUpcomingTrips($driver);
        }
        $driver->update($data);
        ActivityLog::record('driver.updated', $driver, "แก้ไขคนขับ {$driver->name}");

        return response()->json(['driver' => $driver->load('vehicle')->toAdminArray()]);
    }

    /**
     * Creates the driver's Driver Portal account, or resets its password.
     * Sign-in is by phone number; the temporary password is shown once.
     */
    public function account(Request $request, Driver $driver)
    {
        abort_if($driver->status === 'inactive', 422, 'คนขับคนนี้ไม่ได้ทำงานแล้ว');
        $this->guardPortalPhone($driver, $driver->phone);

        $temp = str_pad((string) random_int(0, 99999999), 8, '0', STR_PAD_LEFT); // easy to type on a phone, must be changed at first login
        $driver->loadMissing('user');
        if ($driver->user) {
            $driver->user->update(['password' => $temp, 'must_change_password' => true, 'is_active' => true, 'name' => $driver->name, 'phone' => $driver->phone]);
            $driver->user->tokens()->delete();
            ActivityLog::record('driver.account_reset', $driver, "รีเซ็ตรหัส Driver Portal ของ {$driver->name}");
        } else {
            $user = User::create([
                'name' => $driver->name,
                'email' => "driver-{$driver->id}@drivers.ap756.local", // placeholder; drivers sign in by phone
                'phone' => $driver->phone,
                'password' => $temp,
                'role_id' => Role::where('key', 'driver')->value('id'),
                'is_active' => true,
                'must_change_password' => true,
            ]);
            $driver->update(['user_id' => $user->id]);
            ActivityLog::record('driver.account_created', $driver, "สร้างบัญชี Driver Portal ให้ {$driver->name}");
        }

        return response()->json(['phone' => $driver->phone, 'temporary_password' => $temp]);
    }

    public function disableAccount(Driver $driver)
    {
        $driver->loadMissing('user');
        abort_unless($driver->user, 404);
        $driver->user->update(['is_active' => false]);
        $driver->user->tokens()->delete();
        ActivityLog::record('driver.account_disabled', $driver, "ปิดบัญชี Driver Portal ของ {$driver->name}");

        return response()->json(['ok' => true]);
    }

    /** A driver who stops working must not leave trips assigned to nobody who can see them. */
    private function guardUpcomingTrips(Driver $driver): void
    {
        $codes = $driver->bookings()->whereIn('status', Booking::ACTIVE_STATUSES)->where(fn ($q) => $q->where('pickup_at', '>=', now())->orWhereNotNull('trip_status'))->orderBy('pickup_at')->pluck('code');
        abort_if($codes->isNotEmpty(), 422, "{$driver->name} ยังมีงานที่มอบหมายไว้ {$codes->count()} งาน (".$codes->take(5)->implode(', ').($codes->count() > 5 ? ' ...' : '').') กรุณาเปลี่ยนคนขับของงานเหล่านี้ก่อน');
    }

    public function destroy(Driver $driver)
    {
        $this->guardUpcomingTrips($driver);
        if ($driver->bookings()->exists()) {
            // Keep history: deactivate instead of deleting.
            $driver->update(['status' => 'inactive']);
            ActivityLog::record('driver.deactivated', $driver, "ปิดการใช้งานคนขับ {$driver->name}");

            return response()->json(['ok' => true, 'deactivated' => true]);
        }
        $user = $driver->user()->first();
        $driver->delete();
        if ($user) {
            // The Driver Portal account must not stay behind without a driver.
            $user->tokens()->delete();
            $user->update(['is_active' => false]);
        }
        ActivityLog::record('driver.deleted', null, "ลบคนขับ {$driver->name}");

        return response()->json(['ok' => true]);
    }
}
