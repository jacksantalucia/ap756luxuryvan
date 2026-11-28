<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Expense;
use App\Models\Payment;
use App\Models\Setting;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Finance figures for a date range (Asia/Bangkok dates, inclusive).
 *
 * - Revenue is cash-based: payments received (paid_at) in the period.
 *   Prices include VAT, so output VAT = amount × rate / (100 + rate).
 * - Expenses are by spent_on; their VAT is input VAT, WHT is tax withheld
 *   from suppliers that must be remitted (ภ.ง.ด.3/53).
 * - Deposits held = money received for trips that have not been completed
 *   yet (a liability until the service is delivered).
 */
class FinanceReport
{
    public Carbon $from;

    public Carbon $to;

    private string $tz;

    private float $vatRate;

    private bool $vat;

    public function __construct(string $from, string $to)
    {
        $this->tz = config('app.timezone');
        $this->from = Carbon::parse($from, $this->tz)->startOfDay();
        $this->to = Carbon::parse($to, $this->tz)->endOfDay();
        $company = Setting::get('company');
        $this->vat = (bool) ($company['vat_registered'] ?? true);
        $this->vatRate = (float) ($company['vat_rate'] ?? 7);
    }

    public function vatOf(int $grossAmount): float
    {
        return $this->vat ? round($grossAmount * $this->vatRate / (100 + $this->vatRate), 2) : 0.0;
    }

    /** Payments received in the period. */
    public function revenueRows(): Collection
    {
        return Payment::with('booking:id,code,customer_name,vehicle_id', 'booking.vehicle:id,brand,model')
            ->where('status', Payment::STATUS_PAID)
            ->whereBetween('paid_at', [$this->from, $this->to])
            ->orderBy('paid_at')
            ->get()
            ->map(function (Payment $p) {
                $amount = $p->amountBaht();
                $vat = $this->vatOf($amount);

                return [
                    'date' => $p->paid_at->timezone($this->tz)->format('Y-m-d H:i'),
                    'code' => $p->booking?->code,
                    'customer' => $p->booking?->customer_name,
                    'vehicle' => $p->booking?->vehicle?->name,
                    'type' => $p->plan === 'deposit' ? 'มัดจำ' : 'ชำระเต็ม/ส่วนที่เหลือ',
                    'method' => ['card' => 'บัตรเครดิต', 'qr_promptpay' => 'ThaiQR', 'cash' => 'เงินสด', 'bank_transfer' => 'โอนเงิน'][$p->method] ?? $p->method,
                    'reference' => $p->reference_id,
                    'amount' => $amount,
                    'net' => round($amount - $vat, 2),
                    'vat' => $vat,
                ];
            });
    }

    public function expenseRows(): Collection
    {
        // Only approved expenses count; driver submissions waiting for review are excluded.
        return Expense::with('booking:id,code', 'driver:id,name', 'vehicle:id,brand,model')
            ->where('status', 'approved')
            ->whereBetween('spent_on', [$this->from->toDateString(), $this->to->toDateString()])
            ->orderBy('spent_on')->orderBy('id')
            ->get()
            ->map(fn (Expense $e) => [
                'date' => $e->spent_on->toDateString(),
                'category' => Expense::CATEGORIES[$e->category] ?? $e->category,
                'description' => $e->description,
                'vendor' => $e->vendor,
                'receipt_no' => $e->receipt_no,
                'ref' => $e->booking?->code ?? $e->driver?->name ?? $e->vehicle?->name,
                'amount' => $e->amount,
                'vat' => $e->vat_amount,
                'wht' => $e->withholding_tax,
                'net' => $e->amount - $e->vat_amount,
            ]);
    }

    /** Monthly VAT / WHT summary. */
    public function taxRows(): Collection
    {
        $rev = $this->revenueRows()->groupBy(fn ($r) => substr($r['date'], 0, 7));
        $exp = $this->expenseRows()->groupBy(fn ($r) => substr($r['date'], 0, 7));

        return $this->months()->map(function (string $m) use ($rev, $exp) {
            $sales = (int) ($rev[$m] ?? collect())->sum('amount');
            $outVat = round(($rev[$m] ?? collect())->sum('vat'), 2);
            $inVat = (int) ($exp[$m] ?? collect())->sum('vat');
            $wht = (int) ($exp[$m] ?? collect())->sum('wht');

            return [
                'month' => $m,
                'sales' => $sales,
                'output_vat' => $outVat,
                'purchases' => (int) ($exp[$m] ?? collect())->sum('amount'),
                'input_vat' => $inVat,
                'vat_payable' => round($outVat - $inVat, 2),
                'wht' => $wht,
            ];
        });
    }

    /** Deposits/advance payments held for trips not completed yet (as of the end of the period). */
    public function depositRows(): Collection
    {
        return Booking::with('vehicle:id,brand,model')
            ->where('paid_amount', '>', 0)
            ->whereIn('status', [Booking::STATUS_DEPOSIT_PAID, Booking::STATUS_PAID, Booking::STATUS_CONFIRMED])
            ->where('created_at', '<=', $this->to)
            ->orderBy('pickup_at')
            ->get()
            ->map(fn (Booking $b) => [
                'code' => $b->code,
                'customer' => $b->customer_name,
                'pickup_at' => $b->pickup_at->timezone($this->tz)->format('Y-m-d H:i'),
                'vehicle' => $b->vehicle?->name,
                'status' => Booking::STATUS_LABELS[$b->status] ?? $b->status,
                'total' => $b->total(),
                'paid' => (int) $b->paid_amount,
                'outstanding' => $b->outstandingAmount(),
            ]);
    }

    public function summary(): array
    {
        $rev = $this->revenueRows();
        $exp = $this->expenseRows();
        $deposits = $this->depositRows();
        $revenue = (int) $rev->sum('amount');
        $outVat = round($rev->sum('vat'), 2);
        $expenses = (int) $exp->sum('amount');
        $inVat = (int) $exp->sum('vat');

        $completed = Booking::where('status', Booking::STATUS_COMPLETED)->whereBetween('pickup_at', [$this->from, $this->to]);

        return [
            'period' => ['from' => $this->from->toDateString(), 'to' => $this->to->toDateString()],
            'revenue' => $revenue,
            'revenue_net' => round($revenue - $outVat, 2),
            'deposits_received' => (int) $rev->where('type', 'มัดจำ')->sum('amount'),
            'expenses' => $expenses,
            'expenses_net' => $expenses - $inVat,
            'gross_profit' => round(($revenue - $outVat) - ($expenses - $inVat), 2),
            'output_vat' => $outVat,
            'input_vat' => $inVat,
            'vat_payable' => round($outVat - $inVat, 2),
            'wht' => (int) $exp->sum('wht'),
            'deposits_held' => (int) $deposits->sum('paid'),
            'receivables' => (int) Booking::whereIn('status', [Booking::STATUS_DEPOSIT_PAID, Booking::STATUS_CONFIRMED, Booking::STATUS_PENDING_PAYMENT])
                ->where('price_status', 'confirmed')->get()->sum(fn (Booking $b) => $b->outstandingAmount()),
            'trips_completed' => (clone $completed)->count(),
            'service_value' => (int) (clone $completed)->sum(DB::raw('coalesce(final_price, estimated_price)')),
            'payments_count' => $rev->count(),
            'by_method' => $rev->groupBy('method')->map(fn ($g, $k) => ['label' => $k, 'amount' => (int) $g->sum('amount')])->values(),
            'by_category' => $exp->groupBy('category')->map(fn ($g, $k) => ['label' => $k, 'amount' => (int) $g->sum('amount')])->sortByDesc('amount')->values(),
            'vat_registered' => $this->vat,
            'vat_rate' => $this->vatRate,
        ];
    }

    /** Revenue vs expenses per day (≤ 62 days) or per month. */
    public function series(): array
    {
        $daily = $this->from->diffInDays($this->to) <= 62;
        $fmt = $daily ? 'Y-m-d' : 'Y-m';
        $rev = $this->revenueRows()->groupBy(fn ($r) => substr($r['date'], 0, $daily ? 10 : 7))->map(fn ($g) => (int) $g->sum('amount'));
        $exp = $this->expenseRows()->groupBy(fn ($r) => substr($r['date'], 0, $daily ? 10 : 7))->map(fn ($g) => (int) $g->sum('amount'));

        $keys = [];
        for ($d = $this->from->copy(); $d->lte($this->to); $daily ? $d->addDay() : $d->addMonthNoOverflow()->startOfMonth()) {
            $keys[] = $d->format($fmt);
        }

        return [
            'granularity' => $daily ? 'day' : 'month',
            'points' => collect(array_unique($keys))->values()->map(fn ($k) => ['key' => $k, 'revenue' => $rev[$k] ?? 0, 'expenses' => $exp[$k] ?? 0]),
        ];
    }

    private function months(): Collection
    {
        $out = [];
        for ($d = $this->from->copy()->startOfMonth(); $d->lte($this->to); $d->addMonthNoOverflow()) {
            $out[] = $d->format('Y-m');
        }

        return collect($out);
    }
}
