<?php

use App\Models\Booking;
use Illuminate\Support\Facades\Schedule;

// Release unpaid bookings whose payment window has passed.
Schedule::call(function () {
    Booking::where('status', Booking::STATUS_PENDING_PAYMENT)
        ->where('created_at', '<', now()->subHours(Booking::PAYMENT_WINDOW_HOURS))
        ->whereNull('trip_status') // the driver is already on the way: the customer pays later
        ->update(['status' => Booking::STATUS_EXPIRED]);
})->everyFifteenMinutes();

// Job offers nobody answered go back to "unassigned" in Smart Dispatch.
Schedule::call(fn () => app(\App\Services\JobOffers::class)->expireStale())->everyFiveMinutes();

// Trips over several days: each day that has passed becomes its own work day.
Schedule::call(fn () => \App\Services\DriverRules::rollOver())->hourly();
