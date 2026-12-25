<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\Expense;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class ExpenseController extends Controller
{
    public function index(Request $request)
    {
        $request->validate(['from' => ['nullable', 'date'], 'to' => ['nullable', 'date']]);
        $q = Expense::with(['booking:id,code', 'driver:id,name', 'vehicle:id,brand,model', 'creator:id,name'])->orderByDesc('spent_on')->orderByDesc('id');
        if ($from = $request->query('from')) {
            $q->where('spent_on', '>=', Carbon::parse($from)->toDateString());
        }
        if ($to = $request->query('to')) {
            $q->where('spent_on', '<=', Carbon::parse($to)->toDateString());
        }
        if ($c = $request->query('category')) {
            $q->where('category', $c);
        }
        if ($s = trim((string) $request->query('q'))) {
            $q->where(fn ($w) => $w->where('description', 'ilike', "%$s%")->orWhere('vendor', 'ilike', "%$s%")->orWhere('receipt_no', 'ilike', "%$s%"));
        }
        if ($st = $request->query('status')) {
            $q->where('status', $st);
        }
        if ($request->boolean('from_driver')) {
            $q->where('from_driver', true);
        }
        $total = (clone $q)->reorder()->where('status', 'approved')->sum('amount');
        $page = $q->paginate(30);

        return response()->json([
            'data' => collect($page->items())->map->toAdminArray(),
            'meta' => ['page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total(), 'sum' => (int) $total, 'pending' => Expense::where('status', 'pending')->count()],
            'categories' => collect(Expense::CATEGORIES)->map(fn ($label, $key) => ['key' => $key, 'label' => $label])->values(),
        ]);
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'spent_on' => ['required', 'date', 'before_or_equal:today'],
            'category' => ['required', Rule::in(array_keys(Expense::CATEGORIES))],
            'description' => ['required', 'string', 'max:200'],
            'amount' => ['required', 'integer', 'min:1', 'max:10000000'],
            'vat_amount' => ['nullable', 'integer', 'min:0', 'lte:amount'],
            'withholding_tax' => ['nullable', 'integer', 'min:0', 'lte:amount'],
            'vendor' => ['nullable', 'string', 'max:160'],
            'receipt_no' => ['nullable', 'string', 'max:40'],
            'booking_code' => ['nullable', 'string', 'exists:bookings,code'],
            'driver_id' => ['nullable', 'exists:drivers,id'],
            'vehicle_id' => ['nullable', 'exists:vehicles,id'],
        ]);
        $data['booking_id'] = isset($data['booking_code']) ? Booking::where('code', $data['booking_code'])->value('id') : null;
        unset($data['booking_code']);
        $data['vat_amount'] ??= 0;
        $data['withholding_tax'] ??= 0;

        return $data;
    }

    public function store(Request $request)
    {
        $e = Expense::create($this->validated($request) + ['created_by' => $request->user()->id]);
        ActivityLog::record('finance.expense_created', $e, "บันทึกค่าใช้จ่าย {$e->description} ".number_format($e->amount).' บาท');

        return response()->json($e->load('booking', 'driver', 'vehicle', 'creator')->toAdminArray(), 201);
    }

    public function update(Request $request, Expense $expense)
    {
        $before = $expense->only(['amount', 'vat_amount', 'spent_on', 'category']);
        $expense->update($this->validated($request));
        ActivityLog::record('finance.expense_updated', $expense, "แก้ไขค่าใช้จ่าย {$expense->description}", ['before' => $before]);

        return response()->json($expense->load('booking', 'driver', 'vehicle', 'creator')->toAdminArray());
    }

    /** Approve or reject an expense submitted by a driver. */
    public function review(Request $request, Expense $expense)
    {
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approved', 'rejected'])],
            'reason' => ['required_if:decision,rejected', 'nullable', 'string', 'max:200'],
            'amount' => ['nullable', 'integer', 'min:1', 'max:10000000'],
            'vat_amount' => ['nullable', 'integer', 'min:0'],
        ]);
        abort_unless($expense->status === 'pending', 422, 'รายการนี้ตรวจไปแล้ว');
        abort_if(($data['vat_amount'] ?? $expense->vat_amount) > ($data['amount'] ?? $expense->amount), 422, 'VAT ต้องไม่เกินยอดเงิน');
        $expense->update([
            'status' => $data['decision'],
            'reject_reason' => $data['decision'] === 'rejected' ? $data['reason'] : null,
            'amount' => $data['amount'] ?? $expense->amount,
            'vat_amount' => $data['vat_amount'] ?? $expense->vat_amount,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);
        ActivityLog::record('finance.expense_'.$data['decision'], $expense, ($data['decision'] === 'approved' ? 'อนุมัติ' : 'ไม่อนุมัติ')." ค่าใช้จ่าย {$expense->description} ".number_format($expense->amount).' บาท'.($data['reason'] ?? null ? ": {$data['reason']}" : ''));

        return response()->json($expense->load('booking', 'driver', 'vehicle', 'creator')->toAdminArray());
    }

    public function receipt(Expense $expense)
    {
        abort_unless($expense->receipt_path && \Illuminate\Support\Facades\Storage::disk('local')->exists($expense->receipt_path), 404);

        return response()->file(\Illuminate\Support\Facades\Storage::disk('local')->path($expense->receipt_path), ['Cache-Control' => 'private, max-age=3600']);
    }

    public function destroy(Expense $expense)
    {
        $expense->delete();
        ActivityLog::record('finance.expense_deleted', null, "ลบค่าใช้จ่าย {$expense->description} ".number_format($expense->amount).' บาท', $expense->only(['spent_on', 'amount', 'category']));

        return response()->json(['ok' => true]);
    }
}
