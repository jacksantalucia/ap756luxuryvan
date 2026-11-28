<?php

namespace App\Http\Middleware;

use App\Models\AdminToken;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Authenticates back-office staff by an opaque session token, sent either as
 * the httpOnly cookie set at login or as "Authorization: Bearer <token>".
 *
 * Cookie sessions must also send "X-Requested-With: XMLHttpRequest" on writes:
 * a cross-site form cannot set that header, so this blocks CSRF (the cookie
 * is also SameSite=Strict).
 *
 * Tokens belong to one portal (`guard`): a Driver Portal token is rejected
 * here and a back-office token is rejected by DriverAuthenticate.
 */
class AdminAuthenticate
{
    protected string $guard = 'admin';

    /** Route names allowed while a temporary password is still in use. */
    protected string $authRoutes = 'admin.auth.*';

    protected function cookieName(): string
    {
        return config('rbac.cookie');
    }

    public function handle(Request $request, Closure $next): Response
    {
        $fromCookie = false;
        $plain = $request->bearerToken();
        if (! $plain) {
            $plain = $request->cookie($this->cookieName());
            $fromCookie = (bool) $plain;
        }
        if (! $plain || strlen($plain) < 40) {
            return $this->deny('กรุณาเข้าสู่ระบบ');
        }

        $token = AdminToken::with('user.role')->where('token_hash', hash('sha256', $plain))->first();
        if (! $token || $token->guard !== $this->guard || $token->expires_at->isPast() || ! $token->user?->is_active) {
            if ($token && $token->guard === $this->guard) {
                $token->delete();
            }

            return $this->deny('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
        }

        if ($fromCookie && ! $request->isMethodSafe() && $request->header('X-Requested-With') !== 'XMLHttpRequest') {
            return response()->json(['message' => 'คำขอไม่ถูกต้อง'], 419);
        }

        // Sliding expiry, written at most once a minute.
        if (! $token->last_used_at || $token->last_used_at->lt(now()->subMinute())) {
            $token->forceFill([
                'last_used_at' => now(),
                'expires_at' => now()->addHours($this->sessionHours()),
            ])->save();
        }

        $user = $token->user;
        $request->setUserResolver(fn () => $user);
        $request->attributes->set('admin_token', $token);

        if ($denied = $this->authorizeUser($request)) {
            return $denied;
        }

        // A temporary password must be changed before anything else.
        if ($user->must_change_password && ! $request->routeIs($this->authRoutes)) {
            return response()->json(['message' => 'กรุณาเปลี่ยนรหัสผ่านก่อนใช้งาน', 'code' => 'password_change_required'], 403);
        }

        return $next($request);
    }

    protected function sessionHours(): int
    {
        return (int) config('rbac.session_hours');
    }

    /** Extra per-portal checks; return a response to stop the request. */
    protected function authorizeUser(Request $request): ?Response
    {
        return null;
    }

    protected function deny(string $message): Response
    {
        return response()->json(['message' => $message], 401)
            ->withoutCookie($this->cookieName(), $this->cookiePath());
    }

    protected function cookiePath(): string
    {
        return '/';
    }
}
