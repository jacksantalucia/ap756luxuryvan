<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Payment;
use App\Services\BeamPayment;
use App\Services\PaymentSettlement;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use RuntimeException;

class PaymentController extends Controller
{
    /** Creates a Beam payment link for a booking and returns the checkout URL. */
    public function store(Request $request, string $code, BeamPayment $beam)
    {
        $booking = Booking::openedBy($code, $request->header('X-Booking-Key'));
        $data = $request->validate([
            'method' => ['required', 'in:card,qr_promptpay'],
            'plan' => ['required', 'in:deposit,full'],
        ]);

        // A completed trip can still have a balance (e.g. deposit paid, rest due after the trip):
        // the outstanding check below decides; only cancelled/expired bookings are closed for payment.
        if (in_array($booking->status, [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED], true)) {
            return response()->json(['message' => __('การจองนี้ไม่สามารถชำระเงินได้แล้ว')], 409);
        }

        // Without payment keys every checkout would be the test page, where anyone can "pay" for free.
        if ($beam->isMock() && app()->isProduction()) {
            return response()->json(['message' => __('ขณะนี้ยังไม่เปิดรับชำระเงินออนไลน์ กรุณาติดต่อทีมงานเพื่อชำระเงิน')], 503);
        }

        $outstanding = $booking->outstandingAmount();
        if ($outstanding <= 0) {
            return response()->json(['message' => __('การจองนี้ชำระครบแล้ว')], 409);
        }
        $deposit = $booking->depositAmount();
        // A deposit only makes sense before anything has been paid.
        $amount = ($data['plan'] === 'deposit' && (int) $booking->paid_amount === 0) ? min($deposit, $outstanding) : $outstanding;

        $payment = $booking->payments()->create([
            'provider' => 'beam',
            'method' => $data['method'],
            'plan' => $amount < $outstanding ? 'deposit' : 'full',
            'amount_satang' => $amount * 100,
            'reference_id' => $booking->code.'-'.Str::upper(Str::random(6)),
            'status' => Payment::STATUS_PENDING,
        ]);

        try {
            $link = $beam->createPaymentLink($payment, $booking->load('vehicle'));
        } catch (RuntimeException $e) {
            $payment->update(['status' => Payment::STATUS_FAILED]);

            return response()->json(['message' => $e->getMessage()], 502);
        }

        $payment->update(['payment_link_id' => $link['id'], 'checkout_url' => $link['url']]);

        return response()->json([
            'payment_id' => $payment->id,
            'amount' => $amount,
            'checkout_url' => $link['url'],
            'mock' => $beam->isMock(),
        ], 201);
    }

    /** Mock mode only — lets the local fake checkout page confirm the payment. */
    public function mockComplete(Payment $payment, BeamPayment $beam, PaymentSettlement $settlement)
    {
        abort_unless($beam->isMock() && ! app()->isProduction() && str_starts_with((string) $payment->payment_link_id, 'mock_'), 404);

        $booking = $payment->booking()->first();
        if ($payment->status !== Payment::STATUS_PAID && ($booking->outstandingAmount() <= 0 || in_array($booking->status, [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED], true))) {
            return response()->json(['message' => __('ลิงก์ชำระเงินนี้ใช้ไม่ได้แล้ว กรุณากลับไปดูสถานะการจอง')], 409);
        }

        $settlement->markPaid($payment, ['mock' => true], 'mock_charge_'.$payment->id);

        return response()->json(['ok' => true, 'booking' => $booking->code]);
    }
}
