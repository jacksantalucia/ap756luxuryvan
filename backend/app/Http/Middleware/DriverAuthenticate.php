<?php

namespace App\Http\Middleware;

use App\Models\Driver;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Driver Portal sessions: cookie "ap756_driver" scoped to /driver, tokens with
 * guard "driver", and the account must be linked to an active driver record.
 * The resolved Driver is available as $request->attributes->get('driver').
 */
class DriverAuthenticate extends AdminAuthenticate
{
    public const COOKIE = 'ap756_driver';

    public const PATH = '/driver';

    protected string $guard = 'driver';

    protected string $authRoutes = 'driver.auth.*';

    protected function cookieName(): string
    {
        return self::COOKIE;
    }

    protected function cookiePath(): string
    {
        return self::PATH;
    }

    protected function sessionHours(): int
    {
        return 24 * 7; // drivers stay signed in on their phone for a week of inactivity
    }

    protected function authorizeUser(Request $request): ?Response
    {
        $user = $request->user();
        $driver = Driver::where('user_id', $user->id)->first();
        if (! $driver || ! $user->can('driver.portal') || $driver->status === 'inactive') {
            return response()->json(['message' => 'บัญชีนี้ไม่ได้ผูกกับข้อมูลคนขับ กรุณาติดต่อแอดมิน'], 403);
        }
        $request->attributes->set('driver', $driver);

        return null;
    }
}
