<?php

namespace App\Http\Controllers\Driver;

use App\Http\Controllers\Controller;
use App\Http\Middleware\DriverAuthenticate;
use App\Models\ActivityLog;
use App\Models\AdminToken;
use App\Models\Driver;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

/** Driver Portal sign-in with phone number + password. */
class AuthController extends Controller
{
    public static function normalizePhone(string $phone): string
    {
        $p = preg_replace('/[^\d+]/', '', $phone);

        return str_starts_with($p, '+66') ? '0'.substr($p, 3) : $p;
    }

    public function login(Request $request)
    {
        $data = $request->validate(['phone' => ['required', 'string', 'max:20'], 'password' => ['required', 'string']]);
        $phone = self::normalizePhone($data['phone']);
        $key = 'driver-login:'.$phone.'|'.$request->ip();

        if (RateLimiter::tooManyAttempts($key, 5)) {
            return response()->json(['message' => 'เข้าสู่ระบบผิดหลายครั้ง กรุณารอ '.RateLimiter::availableIn($key).' วินาที'], 429);
        }

        $driver = Driver::with('user.role')->where('phone', $phone)->whereNotNull('user_id')->first();
        $user = $driver?->user;
        $ok = Hash::check($data['password'], $user?->password ?? '$2y$12$'.str_repeat('a', 53));
        if (! $user || ! $ok || ! $user->is_active || $driver->status === 'inactive' || ! $user->can('driver.portal')) {
            RateLimiter::hit($key, 300);
            ActivityLog::create(['action' => 'driver.login_failed', 'description' => $phone, 'ip' => $request->ip(), 'user_id' => $user?->id]);

            return response()->json(['message' => 'เบอร์โทรหรือรหัสผ่านไม่ถูกต้อง'], 422);
        }
        RateLimiter::clear($key);

        $plain = Str::random(64);
        AdminToken::create([
            'guard' => 'driver',
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $plain),
            'ip' => $request->ip(),
            'user_agent' => Str::limit((string) $request->userAgent(), 250, ''),
            'last_used_at' => now(),
            'expires_at' => now()->addDays(7),
        ]);
        $user->update(['last_login_at' => now(), 'last_login_ip' => $request->ip()]);
        $request->setUserResolver(fn () => $user);
        ActivityLog::record('driver.login', $driver, "คนขับ {$driver->name} เข้าสู่ระบบ Driver Portal");

        return response()->json($this->payload($driver))->cookie(
            DriverAuthenticate::COOKIE, $plain, 60 * 24 * 30, DriverAuthenticate::PATH, null, $request->secure(), true, false, 'Strict',
        );
    }

    public function logout(Request $request)
    {
        $request->attributes->get('admin_token')?->delete();

        return response()->json(['ok' => true])->withoutCookie(DriverAuthenticate::COOKIE, DriverAuthenticate::PATH);
    }

    public function changePassword(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', 'different:current_password', Password::min(8)->letters()->numbers()],
        ]);
        if (! Hash::check($data['current_password'], $user->password)) {
            return response()->json(['message' => 'รหัสผ่านปัจจุบันไม่ถูกต้อง', 'errors' => ['current_password' => ['รหัสผ่านปัจจุบันไม่ถูกต้อง']]], 422);
        }
        $user->update(['password' => $data['password'], 'must_change_password' => false]);
        $user->tokens()->where('id', '!=', $request->attributes->get('admin_token')?->id)->delete();
        ActivityLog::record('driver.password_changed', $request->attributes->get('driver'), 'คนขับเปลี่ยนรหัสผ่าน');

        return response()->json($this->payload($request->attributes->get('driver')->fresh('user')));
    }

    public function me(Request $request)
    {
        return response()->json($this->payload($request->attributes->get('driver')));
    }

    private function payload(Driver $driver): array
    {
        return [
            'driver' => ['id' => $driver->id, 'name' => $driver->name, 'nickname' => $driver->nickname, 'phone' => $driver->phone],
            'must_change_password' => (bool) $driver->user?->must_change_password,
        ];
    }
}
