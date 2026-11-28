<?php

use App\Http\Controllers\Driver\AuthController;
use App\Http\Controllers\Driver\PortalController;
use Illuminate\Support\Facades\Route;

/* Driver Portal API, mounted at /api/driver (proxied from /driver/api by the frontend). */

Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:20,1')->name('driver.login');

Route::middleware('driver')->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me'])->name('driver.auth.me');
    Route::post('/auth/logout', [AuthController::class, 'logout'])->name('driver.auth.logout');
    Route::post('/auth/password', [AuthController::class, 'changePassword'])->middleware('throttle:10,1')->name('driver.auth.password');

    Route::get('/home', [PortalController::class, 'home']);
    Route::post('/availability', [PortalController::class, 'availability']);
    Route::post('/vehicle-today', [PortalController::class, 'vehicleToday']);

    Route::get('/jobs/{code}', [PortalController::class, 'show']);
    Route::post('/jobs/{code}/respond', [PortalController::class, 'respond'])->middleware('throttle:30,1');
    Route::post('/jobs/{code}/status', [PortalController::class, 'step'])->middleware('throttle:30,1');
    Route::post('/jobs/{code}/media', [PortalController::class, 'upload'])->middleware('throttle:30,1');
    Route::get('/media/{media}', [PortalController::class, 'media']);
    Route::delete('/media/{media}', [PortalController::class, 'deleteMedia']);

    Route::get('/expenses', [PortalController::class, 'expenses']);
    Route::post('/expenses', [PortalController::class, 'storeExpense'])->middleware('throttle:30,1');

    Route::get('/time', [PortalController::class, 'time']);
    Route::post('/time/clock-{action}', [PortalController::class, 'clock'])->whereIn('action', ['in', 'out']);
});
