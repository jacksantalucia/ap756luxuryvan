<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Route middleware "perm:a,b" — the user needs at least one of the listed permissions. */
class RequirePermission
{
    public function handle(Request $request, Closure $next, string ...$permissions): Response
    {
        $user = $request->user();
        foreach ($permissions as $p) {
            if ($user?->can($p)) {
                return $next($request);
            }
        }

        return response()->json(['message' => 'คุณไม่มีสิทธิ์ใช้งานส่วนนี้'], 403);
    }
}
