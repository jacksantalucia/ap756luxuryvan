<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreBookingRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Services\BookingCreator;
use App\Services\Omnichannel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Customers have no account. A booking opens with the secret key in their link, or with the booking
 * number together with the phone number it was made with. Wrong answers never say what was wrong.
 */
class BookingController extends Controller
{
    /** Wrong tries allowed in LOOKUP_WAIT seconds: per booking number, and per visitor (mobile networks share addresses). */
    private const LOOKUP_PER_CODE = 5;
    private const LOOKUP_PER_IP = 10;
    private const LOOKUP_WAIT = 900;

    private const RELATIONS = ['vehicle', 'payments', 'driver'];

    public function store(StoreBookingRequest $request, BookingCreator $creator)
    {
        $booking = $creator->create($request->validated(), ['source' => 'web']);
        if (filled($request->validated('agent_ref'))) {
            app(\App\Services\AgentCommissions::class)->attach($booking, $request->validated('agent_ref'));
        }

        return (new BookingResource($booking->load(self::RELATIONS)))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, string $code)
    {
        return new BookingResource(Booking::openedBy($code, $request->header('X-Booking-Key'))->load(self::RELATIONS));
    }

    public function lookup(Request $request)
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:20'],
            'phone' => ['required', 'string', 'max:30'],
        ], [], ['code' => 'รหัสการจอง', 'phone' => 'เบอร์โทรศัพท์']);
        $code = strtoupper(trim($data['code']));

        // Every try is counted before the answer is known, so parallel requests cannot slip past the limit.
        $byCode = 'booking-lookup:code:'.sha1($code);
        $byIp = 'booking-lookup:ip:'.$request->ip();
        if (RateLimiter::hit($byCode, self::LOOKUP_WAIT) > self::LOOKUP_PER_CODE || RateLimiter::hit($byIp, self::LOOKUP_WAIT) > self::LOOKUP_PER_IP) {
            return response()->json(['message' => 'ลองหลายครั้งเกินไป กรุณารอ 15 นาที หรือติดต่อทีมงาน'], 429);
        }

        $booking = Booking::where('code', $code)->first();
        if (! $booking || ! hash_equals((string) Omnichannel::digits($booking->phone), (string) Omnichannel::digits($data['phone']))) {
            return response()->json(['message' => 'รหัสการจองหรือเบอร์โทรไม่ถูกต้อง'], 422);
        }
        RateLimiter::clear($byCode);
        RateLimiter::decrement($byIp, self::LOOKUP_WAIT); // only this try: opening an own booking must not reset earlier guesses

        return new BookingResource($booking->load(self::RELATIONS));
    }
}
