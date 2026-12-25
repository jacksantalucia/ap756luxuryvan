<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\Payment;
use App\Services\DriverRules;
use App\Services\PaymentSettlement;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class OrderController extends Controller
{
    public function index(Request $request)
    {
        $request->validate(['from' => ['nullable', 'date'], 'to' => ['nullable', 'date'], 'per_page' => ['nullable', 'integer', 'between:1,100']]);
        $q = Booking::with(['vehicle:id,brand,model,slug', 'driver:id,name', 'customer:id,tier']);

        match ($request->query('view')) {
            'review' => $q->where('price_status', 'estimated')->whereIn('status', Booking::ACTIVE_STATUSES)->orderBy('pickup_at'),
            'upcoming' => $q->whereIn('status', Booking::ACTIVE_STATUSES)->where('pickup_at', '>=', now()->startOfDay())->orderBy('pickup_at'),
            'unpaid' => $q->where('status', Booking::STATUS_PENDING_PAYMENT)->latest(),
            default => $q->latest(),
        };
        if ($s = $request->query('status')) {
            $q->where('status', $s);
        }
        if ($v = $request->query('vehicle_id')) {
            $q->where('vehicle_id', $v);
        }
        if ($from = $request->query('from')) {
            $q->where('pickup_at', '>=', Carbon::parse($from)->startOfDay());
        }
        if ($to = $request->query('to')) {
            $q->where('pickup_at', '<=', Carbon::parse($to)->endOfDay());
        }
        if ($term = trim((string) $request->query('q'))) {
            // Match the phone only when the search looks like one ("081-000" yes, a name or a booking code no).
            $digits = preg_match('/^[\d\s+()-]+$/', $term) ? preg_replace('/\D/', '', $term) : '';
            $q->where(fn ($w) => $w->where('code', 'ilike', "%$term%")->orWhere('customer_name', 'ilike', "%$term%")->when($digits !== '', fn ($x) => $x->orWhere('phone', 'like', "%$digits%")));
        }

        $page = $q->paginate((int) $request->query('per_page', 20) ?: 20);

        return response()->json([
            'data' => collect($page->items())->map->toAdminArray(),
            'meta' => ['page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
            'counts' => [
                'review' => Booking::where('price_status', 'estimated')->whereIn('status', Booking::ACTIVE_STATUSES)->count(),
                'unpaid' => Booking::where('status', Booking::STATUS_PENDING_PAYMENT)->count(),
                'unassigned' => Booking::whereIn('status', Booking::ACTIVE_STATUSES)->whereNull('driver_id')->where('pickup_at', '>=', now())->count(),
            ],
        ]);
    }

    public function show(Booking $booking)
    {
        $booking->load(['vehicle', 'driver', 'customer', 'payments', 'confirmer', 'tripEvents', 'media', 'agent', 'agentCommission']);
        $history = \App\Models\ActivityLog::with('user:id,name')->where('subject_type', 'Booking')->where('subject_id', $booking->id)->latest('created_at')->limit(50)->get()
            ->map(fn ($l) => ['at' => $l->created_at?->toIso8601String(), 'user' => $l->user?->name, 'action' => $l->action, 'description' => $l->description]);

        return response()->json(['order' => $booking->toAdminArray(true), 'history' => $history]);
    }

    /**
     * Pricing confirmation: staff check the automatic estimate, add/remove
     * adjustments (extra stop, waiting time, discount ...) and confirm the price.
     */
    public function review(Request $request, Booking $booking)
    {
        $data = $request->validate([
            'adjustments' => ['array', 'max:20'],
            'adjustments.*.label' => ['required', 'string', 'max:80'],
            'adjustments.*.amount' => ['required', 'integer', 'between:-500000,500000'],
            'admin_note' => ['nullable', 'string', 'max:1000'],
            // Optional: staff type the net price directly; the difference is stored as one adjustment line.
            'final_price' => ['nullable', 'integer', 'between:0,5000000'],
        ]);
        if (in_array($booking->status, [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED, Booking::STATUS_COMPLETED], true)) {
            return response()->json(['message' => 'ไม่สามารถแก้ราคาของงานที่ปิดแล้ว'], 422);
        }

        $adjustments = collect($data['adjustments'] ?? [])->map(fn ($a) => ['label' => trim($a['label']), 'amount' => (int) $a['amount']])
            ->reject(fn ($a) => isset($data['final_price']) && $a['label'] === Booking::PRICE_OVERRIDE_LABEL)->values()->all();
        if (isset($data['final_price'])) {
            $diff = (int) $data['final_price'] - ($booking->estimated_price + array_sum(array_column($adjustments, 'amount')));
            if ($diff !== 0) {
                $adjustments[] = ['label' => Booking::PRICE_OVERRIDE_LABEL, 'amount' => $diff];
            }
        }
        $final = max(0, $booking->estimated_price + array_sum(array_column($adjustments, 'amount')));
        // An overpaid order (two links paid) can still be confirmed at its current price; only going lower is refused.
        if ($final < min($booking->paid_amount, $booking->total())) {
            return response()->json(['message' => 'ราคาสุทธิต่ำกว่ายอดที่ลูกค้าชำระแล้ว ('.number_format($booking->paid_amount).' บาท) กรุณาคืนเงินส่วนต่างก่อน'], 422);
        }

        $before = $booking->total();
        $booking->update([
            'price_adjustments' => $adjustments,
            'final_price' => $final,
            'price_status' => 'confirmed',
            'confirmed_by' => $request->user()->id,
            'confirmed_at' => now(),
            'admin_note' => $data['admin_note'] ?? $booking->admin_note,
            // Price cut now fully covered → paid; price raised above what was paid → back to deposit paid.
            'status' => match (true) {
                $booking->paid_amount > 0 && $booking->paid_amount >= $final && in_array($booking->status, [Booking::STATUS_DEPOSIT_PAID, Booking::STATUS_PENDING_PAYMENT], true) => Booking::STATUS_PAID,
                $booking->status === Booking::STATUS_PAID && $booking->paid_amount < $final => Booking::STATUS_DEPOSIT_PAID,
                default => $booking->status,
            },
        ]);
        ActivityLog::record('order.price_confirmed', $booking, 'ยืนยันราคา '.number_format($final).' บาท'.($before !== $final ? ' (เดิม '.number_format($before).')' : ''), ['adjustments' => $adjustments]);

        return $this->show($booking->fresh());
    }

    public function updateStatus(Request $request, Booking $booking)
    {
        $data = $request->validate([
            'status' => ['required', Rule::in([Booking::STATUS_CONFIRMED, Booking::STATUS_COMPLETED, Booking::STATUS_CANCELLED])],
            'reason' => ['required_if:status,cancelled', 'nullable', 'string', 'max:255'],
        ]);
        $allowed = [
            Booking::STATUS_CONFIRMED => [Booking::STATUS_PENDING_PAYMENT, Booking::STATUS_DEPOSIT_PAID, Booking::STATUS_PAID],
            Booking::STATUS_COMPLETED => [Booking::STATUS_CONFIRMED, Booking::STATUS_PAID, Booking::STATUS_DEPOSIT_PAID],
            Booking::STATUS_CANCELLED => Booking::ACTIVE_STATUSES,
        ][$data['status']];
        if (! in_array($booking->status, $allowed, true)) {
            return response()->json(['message' => 'เปลี่ยนจาก "'.Booking::STATUS_LABELS[$booking->status].'" เป็น "'.Booking::STATUS_LABELS[$data['status']].'" ไม่ได้'], 422);
        }
        if ($data['status'] === Booking::STATUS_CONFIRMED && $booking->price_status !== 'confirmed') {
            return response()->json(['message' => 'กรุณายืนยันราคาก่อนยืนยันงาน'], 422);
        }

        $old = $booking->status;
        $booking->update([
            'status' => $data['status'],
            'cancel_reason' => $data['status'] === Booking::STATUS_CANCELLED ? $data['reason'] : $booking->cancel_reason,
        ]);
        // The driver was already on this trip and can no longer close it in the portal: end their work time here.
        if (in_array($data['status'], [Booking::STATUS_COMPLETED, Booking::STATUS_CANCELLED], true)) {
            DriverRules::endRunningTrip($booking);
        }
        ActivityLog::record('order.status_changed', $booking, Booking::STATUS_LABELS[$old].' → '.Booking::STATUS_LABELS[$data['status']].($data['reason'] ?? null ? ': '.$data['reason'] : ''));

        return $this->show($booking->fresh());
    }

    /** Records money received outside Beam (cash to the driver, bank transfer). */
    public function recordPayment(Request $request, Booking $booking, PaymentSettlement $settlement)
    {
        $data = $request->validate([
            'method' => ['required', Rule::in(['cash', 'bank_transfer'])],
            'amount' => ['required', 'integer', 'min:1'],
            'reference' => ['nullable', 'string', 'max:60'],
        ]);
        if (in_array($booking->status, [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED], true)) {
            return response()->json(['message' => 'งานนี้ถูกยกเลิกแล้ว'], 422);
        }

        // Checked and saved under one lock, so a double click cannot record more money than the balance.
        DB::transaction(function () use ($booking, $data, $settlement, $request) {
            $booking = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();
            abort_if($data['amount'] > $booking->outstandingAmount(), 422, 'ยอดเกินยอดค้างชำระ ('.number_format($booking->outstandingAmount()).' บาท)');
            $payment = $booking->payments()->create([
                'provider' => 'manual',
                'method' => $data['method'],
                'plan' => $data['amount'] >= $booking->outstandingAmount() ? 'full' : 'deposit',
                'amount_satang' => $data['amount'] * 100,
                'reference_id' => $booking->code.'-M'.Str::upper(Str::random(5)),
                'charge_id' => $data['reference'] ?? null,
                'status' => Payment::STATUS_PENDING,
            ]);
            $settlement->markPaid($payment, ['recorded_by' => $request->user()->id]);
        });
        ActivityLog::record('order.payment_recorded', $booking, 'บันทึกรับเงิน '.number_format($data['amount']).' บาท ('.($data['method'] === 'cash' ? 'เงินสด' : 'โอนเงิน').')');

        return $this->show($booking->fresh());
    }

    /** Trip evidence photo / signature (private file). */
    public function media(Booking $booking, \App\Models\TripMedia $media)
    {
        abort_unless($media->booking_id === $booking->id, 404);

        return response()->file(\Illuminate\Support\Facades\Storage::disk('local')->path($media->path), ['Content-Type' => $media->mime, 'Cache-Control' => 'private, max-age=3600']);
    }

    /** The customer's link got into the wrong hands: a new key, and the old link stops working at once. */
    public function renewLink(Booking $booking)
    {
        $booking->forceFill(['access_key' => \Illuminate\Support\Str::random(32)])->saveQuietly();
        ActivityLog::record('order.link_renewed', $booking, 'ออกลิงก์การจองใหม่ให้ลูกค้า ลิงก์เดิมใช้ไม่ได้แล้ว');

        return response()->json(['customer_link' => \App\Services\Omnichannel::siteUrl($booking->customerPath())]);
    }

    public function note(Request $request, Booking $booking)
    {
        $data = $request->validate(['admin_note' => ['nullable', 'string', 'max:1000']]);
        $booking->update($data);
        ActivityLog::record('order.note', $booking, 'แก้ไขบันทึกภายใน');

        return response()->json(['ok' => true]);
    }
}
