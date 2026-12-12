<?php

namespace App\Http\Controllers\Driver;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\CashHandover;
use App\Models\Driver;
use App\Models\Payment;
use App\Services\DriverCash;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Driver Portal: take the balance in cash and hand it over to the company. */
class CashController extends Controller
{
    public function __construct(private DriverCash $cash) {}

    private function driver(Request $request): Driver
    {
        return $request->attributes->get('driver');
    }

    public function collect(Request $request, string $code)
    {
        $data = $request->validate([
            'amount' => ['required', 'integer', 'min:1'],
            'given' => ['required', 'integer', 'between:1,5000000'],
        ], [], ['given' => 'เงินที่รับมา']);
        $d = $this->driver($request);
        $p = $this->cash->collect(Booking::where('code', $code)->where('driver_id', $d->id)->firstOrFail(), $d, $data['amount'], $data['given']);

        return response()->json(['amount' => $p->amountBaht(), 'change' => $data['given'] - $p->amountBaht()], 201);
    }

    public function index(Request $request)
    {
        $d = $this->driver($request);
        $held = DriverCash::held($d->id)->with('booking:id,code,customer_name')->get();
        $due = $held->isEmpty() ? null : DriverCash::dueAt($held->first()->paid_at);

        return response()->json([
            'total' => $held->sum(fn (Payment $p) => $p->amountBaht()),
            'due_at' => $due?->toIso8601String(),
            'overdue' => $due !== null && now()->gt($due),
            'items' => $held->map(fn (Payment $p) => ['id' => $p->id, 'code' => $p->booking?->code, 'customer' => $p->booking?->customer_name, 'amount' => $p->amountBaht(), 'at' => $p->paid_at->toIso8601String()]),
            'handovers' => CashHandover::with('payments.booking:id,code')->where('driver_id', $d->id)->latest('id')->limit(15)->get()->map->toPortalArray(),
        ]);
    }

    public function handOver(Request $request)
    {
        $data = $request->validate([
            'expected' => ['required', 'integer', 'min:1'],
            'method' => ['required', Rule::in(['cash', 'bank_transfer'])],
            'slip' => ['required_if:method,bank_transfer', 'nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
        ], ['slip.required_if' => 'กรุณาแนบสลิปโอนเงิน'], ['slip' => 'สลิป']);
        $slip = $data['method'] === 'bank_transfer' ? $data['slip'] : null;
        abort_if($slip && ! @getimagesize($slip->getRealPath()), 422, 'ไฟล์สลิปไม่ใช่รูปภาพ');
        $path = $slip?->storeAs('cash-slips/'.now()->format('Y/m'), Str::uuid().'.'.$slip->extension(), 'local');
        try {
            $this->cash->handOver($this->driver($request), $data['expected'], $data['method'], $path);
        } catch (\Throwable $e) {
            if ($path) {
                Storage::disk('local')->delete($path); // nothing points to this file
            }
            throw $e;
        }

        return $this->index($request);
    }
}
