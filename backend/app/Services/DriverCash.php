<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\CashHandover;
use App\Models\Driver;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Cash the driver takes from the customer. Two separate facts:
 *  - the customer has paid: the booking's balance is settled the moment the driver records it;
 *  - the company has the money: the cash stays in the driver's name until staff counted it.
 */
class DriverCash
{
    /** Trip steps during which the balance can be collected: from the pick-up point until the trip is closed. */
    public const COLLECT_STEPS = ['arrived', 'picked_up', 'dropped_off'];

    public function __construct(private PaymentSettlement $settlement) {}

    /** @param int $expected the balance the driver saw, so a changed price or an online payment is noticed */
    public function collect(Booking $b, Driver $driver, int $expected, int $given): Payment
    {
        return DB::transaction(function () use ($b, $driver, $expected, $given) {
            $b = Booking::whereKey($b->id)->lockForUpdate()->firstOrFail();
            $due = $b->outstandingAmount();
            abort_if($b->driver_id !== $driver->id || $b->driver_response !== 'accepted', 422, 'งานนี้ไม่ใช่งานของคุณ');
            abort_if(in_array($b->status, [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED], true), 422, 'งานนี้ถูกยกเลิกแล้ว');
            abort_unless(in_array($b->trip_status, self::COLLECT_STEPS, true), 422, 'รับเงินสดได้ตั้งแต่ถึงจุดรับจนถึงก่อนปิดงาน');
            abort_if($due <= 0, 422, 'งานนี้ชำระครบแล้ว ไม่ต้องเก็บเงิน');
            abort_if($due !== $expected, 422, 'ยอดที่ต้องเก็บเปลี่ยนเป็น '.number_format($due).' บาท กรุณาตรวจยอดอีกครั้ง');
            abort_if($given < $due, 422, 'รับเงินไม่ครบ ต้องเก็บ '.number_format($due).' บาท ถ้าลูกค้าจ่ายไม่ครบให้โทรหาแอดมิน');

            $payment = $b->payments()->create([
                'driver_id' => $driver->id,
                'provider' => 'driver',
                'method' => 'cash',
                'plan' => 'full',
                'amount_satang' => $due * 100,
                'reference_id' => $b->code.'-C'.Str::upper(Str::random(5)),
                'status' => Payment::STATUS_PENDING,
            ]);
            $this->settlement->markPaid($payment, ['given' => $given, 'change' => $given - $due]);
            ActivityLog::record('driver.cash_collected', $b, "{$driver->name} รับเงินสด ".number_format($due).' บาท');

            return $payment->fresh();
        });
    }

    /** Collected cash still in drivers' hands, not yet sent to staff. Oldest first. */
    public static function held(?int $driverId = null): Builder
    {
        return Payment::query()->where('method', 'cash')->whereNotNull('driver_id')->whereNull('cash_handover_id')
            ->where('status', Payment::STATUS_PAID)->when($driverId, fn ($q) => $q->where('driver_id', $driverId))->orderBy('paid_at')->orderBy('id');
    }

    /** Last moment to hand over money collected at $paidAt. */
    public static function dueAt(Carbon $paidAt): Carbon
    {
        return $paidAt->copy()->timezone(config('app.timezone'))->addWeekdays((int) (DriverRules::get()['cash_due_days'] ?? 1))->endOfDay();
    }

    /**
     * Puts everything the driver holds into one handover.
     *
     * @param int $expected the total on screen; refused when money was collected or voided meanwhile
     */
    public function handOver(Driver $driver, int $expected, string $method, ?string $slipPath = null): CashHandover
    {
        return DB::transaction(function () use ($driver, $expected, $method, $slipPath) {
            Driver::whereKey($driver->id)->lockForUpdate()->first(); // one handover at a time per driver
            $payments = self::held($driver->id)->lockForUpdate()->get();
            $total = $payments->sum(fn (Payment $p) => $p->amountBaht());
            abort_if($total <= 0, 422, 'ไม่มีเงินสดที่ต้องส่ง');
            abort_if($total !== $expected, 422, 'ยอดเงินสดเปลี่ยนเป็น '.number_format($total).' บาท กรุณาตรวจยอดอีกครั้ง');
            $h = CashHandover::create(['driver_id' => $driver->id, 'method' => $method, 'amount' => $total, 'status' => 'pending', 'slip_path' => $slipPath]);
            Payment::whereIn('id', $payments->pluck('id'))->update(['cash_handover_id' => $h->id]);
            ActivityLog::record('driver.cash_sent', $driver, "{$driver->name} ส่งเงินสด ".number_format($total).' บาท ('.($method === 'cash' ? 'ส่งที่ออฟฟิศ' : 'โอน').')');

            return $h;
        });
    }

    /** Staff counted the money. A different amount needs a reason and stays visible in the history. */
    public function receive(CashHandover $h, int $received, ?string $reason, User $by): void
    {
        DB::transaction(function () use ($h, $received, $reason, $by) {
            $h = $this->lockPending($h);
            $diff = $received - $h->amount;
            abort_if($diff !== 0 && ! trim((string) $reason), 422, 'ยอดที่รับไม่ตรงกับยอดที่เก็บ กรุณาระบุเหตุผล');
            $h->update(['status' => 'received', 'received' => $received, 'reason' => $diff ? $reason : null, 'reviewed_by' => $by->id, 'reviewed_at' => now()]);
            ActivityLog::record('driver.cash_received', $h->driver, "รับเงินสดจาก {$h->driver->name} ".number_format($received).' บาท'.($diff ? ' ('.($diff < 0 ? 'ขาด ' : 'เกิน ').number_format(abs($diff)).": $reason)" : ''));
        });
    }

    /** The money did not arrive: it goes back to the driver's name. */
    public function reject(CashHandover $h, string $reason, User $by): void
    {
        DB::transaction(function () use ($h, $reason, $by) {
            $h = $this->lockPending($h);
            $h->update(['status' => 'rejected', 'reason' => $reason, 'reviewed_by' => $by->id, 'reviewed_at' => now()]);
            Payment::where('cash_handover_id', $h->id)->update(['cash_handover_id' => null]);
            ActivityLog::record('driver.cash_rejected', $h->driver, "ไม่รับยอดเงินสด {$h->driver->name} ".number_format($h->amount)." บาท: $reason");
        });
    }

    /** Takes back a cash payment recorded by mistake; the customer owes the amount again. */
    public function void(Payment $payment, string $reason): void
    {
        DB::transaction(function () use ($payment, $reason) {
            $b = Booking::whereKey($payment->booking_id)->lockForUpdate()->firstOrFail();
            $p = Payment::whereKey($payment->id)->lockForUpdate()->firstOrFail();
            abort_if(! $p->driver_id || $p->method !== 'cash' || $p->status !== Payment::STATUS_PAID, 422, 'รายการนี้ยกเลิกไม่ได้');
            abort_if($p->cash_handover_id !== null, 422, 'เงินก้อนนี้อยู่ในรอบส่งเงินแล้ว กรุณากดไม่รับยอดก่อน');
            $paid = max(0, $b->paid_amount - $p->amountBaht());
            $p->update(['status' => Payment::STATUS_VOID, 'raw' => ['void_reason' => $reason] + ($p->raw ?? [])]);
            $b->update([
                'paid_amount' => $paid,
                'status' => $b->status === Booking::STATUS_PAID && $paid < $b->total() ? ($paid > 0 ? Booking::STATUS_DEPOSIT_PAID : Booking::STATUS_PENDING_PAYMENT) : $b->status,
                // A closed trip now has a balance to follow up.
                'uncollected_reason' => $b->trip_status === 'closed' ? Str::limit("ยกเลิกรายการรับเงินสด: $reason", 240) : $b->uncollected_reason,
            ]);
            ActivityLog::record('order.cash_voided', $b, 'ยกเลิกรายการรับเงินสด '.number_format($p->amountBaht())." บาท: $reason");
        });
    }

    private function lockPending(CashHandover $h): CashHandover
    {
        $h = CashHandover::with('driver')->whereKey($h->id)->lockForUpdate()->firstOrFail();
        abort_unless($h->status === 'pending', 422, 'รายการนี้ตรวจไปแล้ว');

        return $h;
    }
}
