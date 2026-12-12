<?php

use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->alias([
            'admin' => \App\Http\Middleware\AdminAuthenticate::class,
            'perm' => \App\Http\Middleware\RequirePermission::class,
            'driver' => \App\Http\Middleware\DriverAuthenticate::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // Always answer API routes with JSON errors.
        $exceptions->shouldRenderJsonWhen(fn ($request) => $request->is('api/*'));

        // Plain messages for visitors instead of framework text (which also names internal classes).
        $exceptions->render(function (NotFoundHttpException $e, Request $request) {
            if ($request->is('api/*') && ($e->getMessage() === '' || $e->getPrevious() instanceof ModelNotFoundException || str_starts_with($e->getMessage(), 'The route'))) {
                return response()->json(['message' => 'ไม่พบข้อมูลที่ต้องการ'], 404);
            }
        });
        $exceptions->render(function (ThrottleRequestsException $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json(['message' => 'ทำรายการถี่เกินไป กรุณารอสักครู่แล้วลองใหม่'], 429, $e->getHeaders());
            }
        });
    })->create();
