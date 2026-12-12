<?php

use App\Http\Controllers\Api\AgentController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\MapController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\QuoteController;
use App\Http\Controllers\Api\SiteController;
use App\Http\Controllers\Api\VehicleController;
use App\Http\Controllers\Api\WebhookController;
use Illuminate\Support\Facades\Route;

Route::get('/vehicles', [VehicleController::class, 'index']);
Route::get('/vehicles/{vehicle:slug}', [VehicleController::class, 'show']);

// The third throttle argument gives each action its own counter. Without it Laravel counts every
// request of a visitor together, so a few price checks would already block the booking itself.
Route::post('/maps/resolve', [MapController::class, 'resolve'])->middleware('throttle:30,1,maps');
Route::post('/quote', [QuoteController::class, 'store'])->middleware('throttle:60,1,quote');

Route::post('/bookings', [BookingController::class, 'store'])->middleware('throttle:10,1,booking');
Route::post('/bookings/lookup', [BookingController::class, 'lookup'])->middleware('throttle:20,1,lookup');
Route::get('/bookings/{code}', [BookingController::class, 'show'])->middleware('throttle:120,1,booking-show');

Route::post('/bookings/{code}/payments', [PaymentController::class, 'store'])->middleware('throttle:10,1,payment');
// Mock-mode only: simulates Beam confirming the payment.
Route::post('/payments/{payment}/mock-complete', [PaymentController::class, 'mockComplete']);

Route::post('/webhooks/beam', [WebhookController::class, 'beam']);

Route::get('/site', [SiteController::class, 'show']);

// Agent Program: application form and referral-code check.
Route::get('/agents/program', [AgentController::class, 'program']);
Route::post('/agents/apply', [AgentController::class, 'apply'])->middleware('throttle:5,1,agent-apply');
Route::get('/agents/ref/{code}', [AgentController::class, 'ref'])->middleware('throttle:30,1,agent-ref');

// Back office (staff only). The prefix is secret in production (ADMIN_API_PREFIX).
Route::prefix(config('rbac.api_prefix'))->group(base_path('routes/admin.php'));

// Driver Portal (driver accounts only)
Route::prefix('driver')->group(base_path('routes/driver.php'));
