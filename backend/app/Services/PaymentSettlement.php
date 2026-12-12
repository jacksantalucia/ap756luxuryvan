<?php

namespace App\Services;

use App\Models\ActivityLog;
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
                // Keep "confirmed"/"completed"/"cancelled" set by staff; only move the payment stages forward.
                'status' => in_array($booking->status, [Booking::STATUS_CONFIRMED, Booking::STATUS_COMPLETED, Booking::STATUS_CANCELLED], true)
                    ? $booking->status
                    : ($paid >= $booking->total() ? Booking::STATUS_PAID : Booking::STATUS_DEPOSIT_PAID),
            ]);

            // Money that has to go back (an old link paid after cancelling, or two links paid): tell staff on the order.
            if ($booking->status === Booking::STATUS_CANCELLED) {
                ActivityLog::record('order.refund_due', $booking, 'ลูกค้าชำระ '.number_format($locked->amountBaht()).' บาท หลังยกเลิกการจองแล้ว · ต้องคืนเงิน');
            } elseif ($paid > $booking->total()) {
                ActivityLog::record('order.refund_due', $booking, 'ลูกค้าชำระเกินราคา '.number_format($paid - $booking->total()).' บาท · ต้องคืนเงินส่วนเกิน');
            }

            return $booking;
        });

        // A paid booking that the AI bot created in chat becomes a ticket for staff.
        if ($settled && $settled->status !== Booking::STATUS_CANCELLED) {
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
