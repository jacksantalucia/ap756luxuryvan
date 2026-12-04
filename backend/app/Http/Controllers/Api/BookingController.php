<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreBookingRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Services\BookingCreator;

class BookingController extends Controller
{
    public function store(StoreBookingRequest $request, BookingCreator $creator)
    {
        $booking = $creator->create($request->validated(), ['source' => 'web']);
        if (filled($request->validated('agent_ref'))) {
            app(\App\Services\AgentCommissions::class)->attach($booking, $request->validated('agent_ref'));
        }

        return (new BookingResource($booking->load('vehicle', 'payments')))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Booking $booking)
    {
        return new BookingResource($booking->load('vehicle', 'payments'));
    }
}
