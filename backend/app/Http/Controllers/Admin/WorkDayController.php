<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Expense;
use App\Models\Setting;
use App\Models\WorkDay;
use App\Services\DriverRules;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Drivers' timesheets: OT / allowance approval and the company rules. */
class WorkDayController extends Controller
{
    public function index(Request $request)
    {
        DriverRules::rollOver();
        $q = WorkDay::with('driver:id,name,nickname', 'vehicle:id,brand,model', 'reviewer:id,name')->orderByDesc('work_date')->orderBy('driver_id');
        if ($s = $request->query('status')) {
            $q->where('status', $s);
        }
        if ($d = $request->query('driver_id')) {
            $q->where('driver_id', $d);
        }
        $page = $q->paginate(30);

        return response()->json([
            'data' => collect($page->items())->map(fn (WorkDay $w) => $w->toPortalArray() + [
                'driver' => $w->driver?->name,
                'driver_nickname' => $w->driver?->nickname,
                'reviewed_by' => $w->reviewer?->name,
                'reviewed_at' => $w->reviewed_at?->toIso8601String(),
                'editable' => $this->editable($w),
            ]),
            'meta' => ['page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total(), 'pending' => WorkDay::where('status', 'pending')->count()],
        ]);
    }

    /** A finished day whose pay is not in the finance report yet. */
    private function editable(WorkDay $w): bool
    {
        return $w->clock_in && $w->clock_out && ! $w->expense_id;
    }

    /** Corrects the hours, e.g. a late evening in the middle of a trip over several days. OT is worked out again. */
    public function update(Request $request, WorkDay $workDay)
    {
        $data = $request->validate([
            'clock_in' => ['required', 'date_format:H:i'],
            'clock_out' => ['required', 'date_format:H:i', 'different:clock_in'],
        ], ['clock_out.different' => 'เวลาเลิกงานต้องไม่ตรงกับเวลาเริ่มงาน'], ['clock_in' => 'เวลาเริ่มงาน', 'clock_out' => 'เวลาเลิกงาน']);
        $note = DB::transaction(function () use ($workDay, $data) {
            $workDay->setRawAttributes(WorkDay::whereKey($workDay->id)->lockForUpdate()->firstOrFail()->getAttributes(), true);
            abort_unless($this->editable($workDay), 422, 'แก้เวลาได้เฉพาะวันที่ปิดงานแล้วและยังไม่บันทึกเป็นค่าใช้จ่าย');
            $tz = config('app.timezone');
            $at = fn (string $time) => Carbon::parse($workDay->work_date->toDateString().' '.$time, $tz);
            $in = $at($data['clock_in']);
            $out = $at($data['clock_out']);
            $old = $workDay->clock_in->timezone($tz)->format('H:i').'–'.$workDay->clock_out->timezone($tz)->format('H:i');
            $workDay->fill(['clock_in' => $in, 'clock_out' => $out->lt($in) ? $out->addDay() : $out, 'reject_reason' => null, 'reviewed_by' => null, 'reviewed_at' => null]);
            DriverRules::settle($workDay, $workDay->allowance > 0)->save();

            return $old.' → '.$data['clock_in'].'–'.$data['clock_out'];
        });
        ActivityLog::record('driver.timesheet_edited', $workDay->driver, "แก้เวลาทำงาน {$workDay->driver->name} ".$workDay->work_date->format('d/m/Y')." {$note}");

        return response()->json(['ok' => true]);
    }

    public function review(Request $request, WorkDay $workDay)
    {
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approved', 'rejected'])],
            'reason' => ['required_if:decision,rejected', 'nullable', 'string', 'max:200'],
        ]);
        DB::transaction(function () use ($workDay, $data, $request) {
            $workDay->setRawAttributes(WorkDay::whereKey($workDay->id)->lockForUpdate()->firstOrFail()->getAttributes(), true);
            abort_unless($workDay->status === 'pending', 422, 'รายการนี้ตรวจไปแล้ว');
            // A later trip can reopen a day that was approved before: its pay is updated, not booked a second time.
            $expenseId = $workDay->expense_id;
            $booked = $expenseId ? Expense::find($expenseId) : null;
            $pay = $workDay->ot_amount + $workDay->allowance;
            // Approved OT/allowance becomes a salary expense so it shows in the finance reports.
            if ($data['decision'] === 'approved' && $booked) {
                $booked->update(['amount' => $pay]);
            } elseif ($data['decision'] === 'approved' && $pay > 0) {
                $expenseId = Expense::create([
                    'spent_on' => $workDay->work_date->toDateString(),
                    'category' => 'salary',
                    'status' => 'approved',
                    'description' => "OT/เบี้ยเลี้ยง {$workDay->driver->name} ".$workDay->work_date->format('d/m/Y'),
                    'amount' => $pay,
                    'driver_id' => $workDay->driver_id,
                    'vehicle_id' => $workDay->vehicle_id,
                    'created_by' => $request->user()->id,
                ])->id;
            }
            if ($data['decision'] === 'rejected' && $booked) {
                $booked->delete(); // the report must not keep pay for a day that is now refused
                $expenseId = null;
            }
            $workDay->update([
                'status' => $data['decision'],
                'reject_reason' => $data['decision'] === 'rejected' ? $data['reason'] : null,
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
                'expense_id' => $expenseId,
            ]);
        });
        ActivityLog::record('driver.timesheet_'.$data['decision'], $workDay->driver, ($data['decision'] === 'approved' ? 'อนุมัติ' : 'ไม่อนุมัติ')." OT/เบี้ยเลี้ยง {$workDay->driver->name} ".$workDay->work_date->format('d/m/Y').' ฿'.number_format($workDay->ot_amount + $workDay->allowance));

        return response()->json(['ok' => true]);
    }

    public function rules()
    {
        return response()->json(DriverRules::get());
    }

    public function updateRules(Request $request)
    {
        $data = $request->validate([
            'offer_minutes' => ['required', 'integer', 'between:1,1440'],
            'regular_hours' => ['required', 'numeric', 'between:1,24'],
            'ot_rate' => ['required', 'integer', 'between:0,10000'],
            'allowance' => ['required', 'integer', 'between:0,10000'],
            'allowance_min_km' => ['required', 'integer', 'between:0,2000'],
            'cash_due_days' => ['sometimes', 'required', 'integer', 'between:0,30'],
        ]);
        Setting::put('driver_rules', $data + DriverRules::get(), $request->user()->id);
        ActivityLog::record('driver.rules_updated', null, 'แก้ไขกติกาคนขับ (OT/เบี้ยเลี้ยง/เวลาตอบรับงาน)', $data);

        return response()->json(DriverRules::get());
    }
}
