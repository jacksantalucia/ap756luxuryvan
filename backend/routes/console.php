<?php

use App\Models\Booking;
use Illuminate\Support\Facades\Schedule;

// Release unpaid bookings whose payment window has passed.
Schedule::call(function () {
    Booking::where('status', Booking::STATUS_PENDING_PAYMENT)
        ->where('created_at', '<', now()->subHours(2))
        ->update(['status' => Booking::STATUS_EXPIRED]);
})->everyFifteenMinutes();

// Job offers nobody answered go back to "unassigned" in Smart Dispatch.
Schedule::call(fn () => app(\App\Services\JobOffers::class)->expireStale())->everyFiveMinutes();
