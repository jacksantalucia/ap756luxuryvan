<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Search and filter values in the address are single values. A list ("?q[]=x") is answered here instead of failing later. */
class SingleValueFilters
{
    public function handle(Request $request, Closure $next): Response
    {
        foreach ($request->query() as $value) {
            abort_if(is_array($value), 422, 'ตัวกรองไม่ถูกต้อง');
        }

        return $next($request);
    }
}
