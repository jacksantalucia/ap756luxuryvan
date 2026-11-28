<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Payment;
use Illuminate\Support\Facades\DB;

/** Applies a confirmed payment to its booking exactly once. */
class PaymentSettlement
{
    public function markPaid(Payment $payment, array $raw = [], ?string $chargeId = null): void
    {
        DB::transaction(function () use ($payment, $raw, $chargeId) {
            /** @var Payment $locked */
            $locked = Payment::whereKey($payment->id)->lockForUpdate()->firstOrFail();
            if ($locked->status === Payment::STATUS_PAID) {
                return; // idempotent: Beam may deliver the same webhook more than once
            }

            $locked->update([
                'status' => Payment::STATUS_PAID,
                'paid_at' => now(),
                'charge_id' => $chargeId ?? $locked->charge_id,
                'raw' => $raw ?: $locked->raw,
            ]);

            /** @var Booking $booking */
            $booking = Booking::whereKey($locked->booking_id)->lockForUpdate()->firstOrFail();
            $paid = $booking->paid_amount + $locked->amountBaht();
            $booking->update([
                'paid_amount' => $paid,
                // Keep "confirmed"/"completed" set by staff; only move the payment stages forward.
                'status' => in_array($booking->status, [Booking::STATUS_CONFIRMED, Booking::STATUS_COMPLETED], true)
                    ? $booking->status
                    : ($paid >= $booking->total() ? Booking::STATUS_PAID : Booking::STATUS_DEPOSIT_PAID),
            ]);
        });
    }

    public function markFailed(Payment $payment, array $raw = []): void
    {
        if ($payment->status === Payment::STATUS_PENDING) {
            $payment->update(['status' => Payment::STATUS_FAILED, 'raw' => $raw]);
        }
    }
}
