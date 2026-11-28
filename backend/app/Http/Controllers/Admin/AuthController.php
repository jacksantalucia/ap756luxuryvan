<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\AdminToken;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);
        $email = Str::lower(trim($data['email']));
        $key = 'admin-login:'.$email.'|'.$request->ip();

        if (RateLimiter::tooManyAttempts($key, 5)) {
            $sec = RateLimiter::availableIn($key);

            return response()->json(['message' => "เข้าสู่ระบบผิดหลายครั้ง กรุณารอ {$sec} วินาที"], 429);
        }

        $user = User::with('role')->where('email', $email)->first();
        // Always run a hash check so response time does not reveal which emails exist.
        $ok = Hash::check($data['password'], $user?->password ?? '$2y$12$'.str_repeat('a', 53));
        if (! $user || ! $ok || ! $user->is_active) {
            RateLimiter::hit($key, 300);
            ActivityLog::create(['action' => 'auth.login_failed', 'description' => $email, 'ip' => $request->ip(), 'user_id' => $user?->id]);

            return response()->json(['message' => $user && ! $user->is_active && $ok ? 'บัญชีนี้ถูกระงับการใช้งาน' : 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'], 422);
        }
        RateLimiter::clear($key);
        if ($user->role?->key === 'driver') {
            return response()->json(['message' => 'บัญชีคนขับรถใช้เข้าได้เฉพาะ Driver Portal'], 422);
        }

        $plain = Str::random(64);
        AdminToken::create([
            'guard' => 'admin',
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $plain),
            'ip' => $request->ip(),
            'user_agent' => Str::limit((string) $request->userAgent(), 250, ''),
            'last_used_at' => now(),
            'expires_at' => now()->addHours(config('rbac.session_hours')),
        ]);
        $user->update(['last_login_at' => now(), 'last_login_ip' => $request->ip()]);
        $request->setUserResolver(fn () => $user);
        ActivityLog::record('auth.login', $user, 'เข้าสู่ระบบ');

        return response()->json($this->payload($user))->cookie(
            config('rbac.cookie'), $plain, config('rbac.session_hours') * 60 * 24, // browser keeps it; the server enforces expiry
            '/', null, $request->secure(), true, false, 'Strict',
        );
    }

    public function me(Request $request)
    {
        return response()->json($this->payload($request->user()));
    }

    public function logout(Request $request)
    {
        $request->attributes->get('admin_token')?->delete();
        ActivityLog::record('auth.logout', $request->user(), 'ออกจากระบบ');

        return response()->json(['ok' => true])->withoutCookie(config('rbac.cookie'));
    }

    public function changePassword(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', 'different:current_password', Password::min(10)->letters()->numbers()],
        ]);
        if (! Hash::check($data['current_password'], $user->password)) {
            return response()->json(['message' => 'รหัสผ่านปัจจุบันไม่ถูกต้อง', 'errors' => ['current_password' => ['รหัสผ่านปัจจุบันไม่ถูกต้อง']]], 422);
        }

        $user->update(['password' => $data['password'], 'must_change_password' => false]);
        // Sign out every other session.
        $current = $request->attributes->get('admin_token');
        $user->tokens()->where('id', '!=', $current?->id)->delete();
        ActivityLog::record('auth.password_changed', $user, 'เปลี่ยนรหัสผ่าน');

        return response()->json($this->payload($user->fresh('role')));
    }

    private function payload(User $user): array
    {
        return ['user' => $user->toAdminArray(), 'permissions' => $user->permissions()];
    }
}
