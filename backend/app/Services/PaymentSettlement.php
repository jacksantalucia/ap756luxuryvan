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
        $settled = DB::transaction(function () use ($payment, $raw, $chargeId) {
            /** @var Payment $locked */
            $locked = Payment::whereKey($payment->id)->lockForUpdate()->firstOrFail();
            if ($locked->status === Payment::STATUS_PAID) {
                return null; // idempotent: Beam may deliver the same webhook more than once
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

            return $booking;
        });

        // A paid booking that the AI bot created in chat becomes a ticket for staff.
        if ($settled) {
            try {
                app(TicketService::class)->openNewOrder($settled);
            } catch (\Throwable $e) {
                report($e); // never fail the payment because of a ticket
            }
        }
    }

    public function markFailed(Payment $payment, array $raw = []): void
    {
        if ($payment->status === Payment::STATUS_PENDING) {
            $payment->update(['status' => Payment::STATUS_FAILED, 'raw' => $raw]);
        }
    }
}
