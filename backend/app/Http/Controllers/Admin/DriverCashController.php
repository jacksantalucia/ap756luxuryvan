<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\CashHandover;
use App\Models\Driver;
use App\Models\Payment;
use App\Services\DriverCash;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/** Cash collected by drivers: who holds how much, counting it, and balances still to follow up. */
class DriverCashController extends Controller
{
    public function __construct(private DriverCash $cash) {}

    public function index()
    {
        $tz = config('app.timezone');
        $held = DriverCash::held()->with('booking:id,code,customer_name')->get()->groupBy('driver_id');
        $drivers = Driver::whereIn('id', $held->keys())->get(['id', 'name', 'phone'])->keyBy('id');
        $handovers = fn () => CashHandover::with('driver:id,name', 'reviewer:id,name', 'payments.booking:id,code');
        $row = fn (CashHandover $h) => $h->toPortalArray() + ['driver' => $h->driver?->name, 'reviewed_by' => $h->reviewer?->name];
        $job = fn (Booking $b) => [
            'code' => $b->code, 'customer' => $b->customer_name, 'phone' => $b->phone, 'driver' => $b->driver?->name,
            'pickup_at' => $b->pickup_at->toIso8601String(), 'outstanding' => $b->outstandingAmount(),
            'price_confirmed' => $b->price_status === 'confirmed', 'reason' => $b->uncollected_reason,
        ];

        return response()->json([
            'drivers' => $held->map(function (Collection $list, $id) use ($drivers) {
                $due = DriverCash::dueAt($list->first()->paid_at);

                return [
                    'id' => (int) $id,
                    'name' => $drivers[$id]?->name,
                    'phone' => $drivers[$id]?->phone,
                    'total' => $list->sum(fn (Payment $p) => $p->amountBaht()),
                    'due_at' => $due->toIso8601String(),
                    'overdue' => now()->gt($due),
                    'items' => $list->map(fn (Payment $p) => ['id' => $p->id, 'code' => $p->booking?->code, 'customer' => $p->booking?->customer_name, 'amount' => $p->amountBaht(), 'at' => $p->paid_at->toIso8601String()])->values(),
                ];
            })->sortBy('due_at')->values(),
            'pending' => $handovers()->where('status', 'pending')->oldest()->get()->map($row),
            'history' => $handovers()->where('status', '!=', 'pending')->latest('reviewed_at')->latest('id')->limit(30)->get()->map($row),
            // Closed without the balance: staff follow up with the customer.
            'uncollected' => $this->uncollected()->map($job)->values(),
            // Trips of today and tomorrow whose driver has to collect.
            'upcoming' => Booking::with('driver:id,name')->whereNotNull('driver_id')->whereIn('status', Booking::ACTIVE_STATUSES)
                ->whereBetween('pickup_at', [now($tz)->startOfDay(), now($tz)->addDay()->endOfDay()])->orderBy('pickup_at')->get()
                ->filter(fn (Booking $b) => $b->outstandingAmount() > 0)->map($job)->values(),
        ]);
    }

    private function uncollected(): Collection
    {
        return Booking::with('driver:id,name')->whereNotNull('uncollected_reason')
            ->whereNotIn('status', [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED])->orderByDesc('pickup_at')->get()
            ->filter(fn (Booking $b) => $b->outstandingAmount() > 0);
    }

    /** Menu badge: what staff have to act on. */
    public function summary()
    {
        $overdue = DriverCash::held()->get()->groupBy('driver_id')->filter(fn ($l) => now()->gt(DriverCash::dueAt($l->first()->paid_at)))->count();

        return response()->json(['todo' => CashHandover::where('status', 'pending')->count() + $overdue + $this->uncollected()->count()]);
    }

    /** The driver brings the cash to the office: counted on the spot, without a request from the driver first. */
    public function receiveFromDriver(Request $request, Driver $driver)
    {
        $data = $request->validate(['expected' => ['required', 'integer', 'min:1']] + $this->countRules());
        DB::transaction(function () use ($driver, $data, $request) {
            $h = $this->cash->handOver($driver, $data['expected'], 'cash');
            $this->cash->receive($h, $data['received'], $data['reason'] ?? null, $request->user());
        });

        return $this->index();
    }

    public function review(Request $request, CashHandover $handover)
    {
        $decision = $request->validate(['decision' => ['required', Rule::in(['received', 'rejected'])]])['decision'];
        if ($decision === 'received') {
            $data = $request->validate($this->countRules());
            $this->cash->receive($handover, $data['received'], $data['reason'] ?? null, $request->user());
        } else {
            $this->cash->reject($handover, $request->validate($this->reasonRule())['reason'], $request->user());
        }

        return $this->index();
    }

    private function countRules(): array
    {
        return ['received' => ['required', 'integer', 'between:0,5000000'], 'reason' => ['nullable', 'string', 'max:200']];
    }

    private function reasonRule(): array
    {
        return ['reason' => ['required', 'string', 'max:200']];
    }

    public function slip(CashHandover $handover)
    {
        abort_unless($handover->slip_path && Storage::disk('local')->exists($handover->slip_path), 404);

        return response()->file(Storage::disk('local')->path($handover->slip_path), ['Cache-Control' => 'private, max-age=3600']);
    }

    public function void(Request $request, Payment $payment)
    {
        $this->cash->void($payment, $request->validate($this->reasonRule())['reason']);

        return $this->index();
    }
}
