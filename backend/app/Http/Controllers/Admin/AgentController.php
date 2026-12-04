<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Agent;
use App\Models\AgentCommission;
use App\Models\AgentPayout;
use App\Models\Booking;
use App\Models\Setting;
use App\Services\AgentCommissions;
use App\Services\ReportExporter;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Back office for the Agent Program: agents, commissions and monthly payouts. */
class AgentController extends Controller
{
    public function __construct(private AgentCommissions $svc) {}

    private function canSeeAccount(Request $request): bool
    {
        return $request->user()->can('commissions.pay');
    }

    /** Badges for the sidebar. */
    public function summary()
    {
        return response()->json([
            'pending_agents' => Agent::where('status', 'pending')->count(),
            'ready_commissions' => AgentCommission::where('status', 'pending')->whereNotNull('eligible_at')->where('eligible_at', '<=', now())->count(),
        ]);
    }

    /** Per-agent figures: this month's referred jobs and sales, all-time commission and what is still unpaid. */
    private function stats(array $ids): array
    {
        $month = now()->startOfMonth();
        $jobs = Booking::whereIn('agent_id', $ids)->where('created_at', '>=', $month)
            ->whereNotIn('status', [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED])
            ->selectRaw('agent_id, count(*) as jobs, coalesce(sum(paid_amount), 0) as sales')->groupBy('agent_id')->get()->keyBy('agent_id');
        $com = AgentCommission::whereIn('agent_id', $ids)->where('status', '!=', 'void')
            ->selectRaw("agent_id, sum(amount) as total, sum(case when status in ('pending','approved') then amount else 0 end) as unpaid")
            ->groupBy('agent_id')->get()->keyBy('agent_id');

        return collect($ids)->mapWithKeys(fn ($id) => [$id => [
            'jobs' => (int) ($jobs[$id]->jobs ?? 0),
            'sales' => (int) ($jobs[$id]->sales ?? 0),
            'commission' => (int) ($com[$id]->total ?? 0),
            'unpaid' => (int) ($com[$id]->unpaid ?? 0),
        ]])->all();
    }

    public function index(Request $request)
    {
        $q = Agent::query()->orderByRaw("case status when 'pending' then 0 when 'active' then 1 else 2 end")->orderByDesc('id');
        if (($status = $request->query('status')) && in_array($status, Agent::STATUSES, true)) {
            $q->where('status', $status);
        }
        if ($s = trim((string) $request->query('q'))) {
            $q->where(fn ($w) => $w->where('name', 'ilike', "%$s%")->orWhere('code', 'ilike', "%$s%")->when(preg_replace('/\D/', '', $s), fn ($x, $d) => $x->orWhere('phone', 'like', "%$d%")));
        }
        $rows = $q->limit(300)->get();
        $stats = $this->stats($rows->pluck('id')->all());
        $month = now()->startOfMonth();

        return response()->json([
            'agents' => $rows->map(fn (Agent $a) => $a->toAdminArray(false, $stats[$a->id]))->values(),
            'counts' => Agent::selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status'),
            'totals' => [
                'active' => Agent::where('status', 'active')->count(),
                'new_this_month' => Agent::where('status', 'active')->where('approved_at', '>=', $month)->count(),
                'sales_month' => (int) Booking::whereNotNull('agent_id')->where('created_at', '>=', $month)->whereNotIn('status', [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED])->sum('paid_amount'),
                'jobs_month' => Booking::whereNotNull('agent_id')->where('created_at', '>=', $month)->whereNotIn('status', [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED])->count(),
                'unpaid' => (int) AgentCommission::whereIn('status', ['pending', 'approved'])->sum('amount'),
            ],
            'program' => Setting::get('agent_program'),
        ]);
    }

    public function show(Request $request, Agent $agent)
    {
        $agent->load('approver:id,name');
        $commissions = AgentCommission::with('booking.vehicle')->where('agent_id', $agent->id)->latest('id')->limit(100)->get();
        $bookings = Booking::with('vehicle')->where('agent_id', $agent->id)->latest('id')->limit(50)->get();

        return response()->json([
            'agent' => $agent->toAdminArray($this->canSeeAccount($request), $this->stats([$agent->id])[$agent->id]),
            'commissions' => $commissions->map->toAdminArray()->values(),
            'bookings' => $bookings->map(fn (Booking $b) => $b->toAdminArray())->values(),
        ]);
    }

    /** Active agents for the "assign agent" picker on an order. */
    public function options()
    {
        return response()->json(['agents' => Agent::where('status', 'active')->orderBy('code')->get(['id', 'code', 'name', 'commission_rate'])
            ->map(fn (Agent $a) => ['id' => $a->id, 'code' => $a->code, 'name' => $a->name, 'rate' => $a->effectiveRate()])]);
    }

    public function update(Request $request, Agent $agent)
    {
        $data = $request->validate([
            'action' => ['sometimes', Rule::in(['approve', 'reject', 'suspend', 'activate'])],
            'commission_rate' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:50'],
            'note' => ['sometimes', 'nullable', 'string', 'max:500'],
            'name' => ['sometimes', 'string', 'min:2', 'max:150'],
            'contact_name' => ['sometimes', 'nullable', 'string', 'max:120'],
            'phone' => ['sometimes', 'regex:/^0\d{8,9}$/'],
            'email' => ['sometimes', 'nullable', 'email', 'max:150'],
            'line_id' => ['sometimes', 'nullable', 'string', 'max:60'],
            'tax_id' => ['sometimes', 'nullable', 'regex:/^\d{13}$/'],
            'address' => ['sometimes', 'nullable', 'string', 'max:500'],
            'bank_name' => ['sometimes', 'nullable', 'string', 'max:60'],
            'bank_account_name' => ['sometimes', 'nullable', 'string', 'max:150'],
        ]);
        $action = $data['action'] ?? null;
        unset($data['action']);

        $allowed = ['approve' => ['pending', 'rejected'], 'reject' => ['pending'], 'suspend' => ['active'], 'activate' => ['suspended']];
        if ($action && ! in_array($agent->status, $allowed[$action], true)) {
            return response()->json(['message' => 'ทำรายการนี้กับ agent สถานะ "'.Agent::STATUS_LABELS[$agent->status].'" ไม่ได้'], 422);
        }
        if (array_key_exists('commission_rate', $data) && (float) $data['commission_rate'] === Agent::defaultRate()) {
            $data['commission_rate'] = null; // same as the program default: follow the default if it changes later
        }

        $agent->fill($data);
        match ($action) {
            'approve' => $agent->fill(['status' => 'active', 'code' => $agent->code ?? Agent::nextCode(), 'approved_by' => $request->user()->id, 'approved_at' => now()]),
            'reject' => $agent->fill(['status' => 'rejected']),
            'suspend' => $agent->fill(['status' => 'suspended']),
            'activate' => $agent->fill(['status' => 'active']),
            default => null,
        };
        $changes = array_keys($agent->getDirty());
        $agent->save();

        $labels = ['approve' => 'อนุมัติ agent', 'reject' => 'ไม่อนุมัติ agent', 'suspend' => 'ระงับ agent', 'activate' => 'เปิดใช้งาน agent อีกครั้ง'];
        ActivityLog::record('agent.'.($action ?? 'updated'), $agent, ($labels[$action] ?? 'แก้ไขข้อมูล agent').' '.($agent->code ?? $agent->name), ['fields' => $changes]);

        return $this->show($request, $agent->fresh());
    }

    public function assignToOrder(Request $request, Booking $booking)
    {
        $data = $request->validate(['agent_id' => ['nullable', 'integer', 'exists:agents,id']]);
        $agent = $data['agent_id'] ? Agent::find($data['agent_id']) : null;
        $this->svc->assign($booking, $agent);
        ActivityLog::record('order.agent_changed', $booking, $agent ? "ผูก agent {$agent->code} {$agent->name}" : 'นำ agent ออก');

        return app(OrderController::class)->show($booking->fresh());
    }

    public function commissions(Request $request)
    {
        $q = AgentCommission::with('agent:id,code,name', 'booking.vehicle')->latest('id');
        match ($request->query('status', 'ready')) {
            'ready' => $q->where('status', 'pending')->whereNotNull('eligible_at')->where('eligible_at', '<=', now())->reorder('eligible_at'),
            'pending' => $q->where('status', 'pending')->where(fn ($w) => $w->whereNull('eligible_at')->orWhere('eligible_at', '>', now())),
            'approved' => $q->where('status', 'approved'),
            'paid' => $q->where('status', 'paid'),
            'void' => $q->where('status', 'void'),
            default => null,
        };
        if ($agentId = $request->integer('agent_id')) {
            $q->where('agent_id', $agentId);
        }
        $readyQ = fn () => AgentCommission::where('status', 'pending')->whereNotNull('eligible_at')->where('eligible_at', '<=', now());

        return response()->json([
            'commissions' => $q->limit(300)->get()->map->toAdminArray()->values(),
            'counts' => [
                'pending' => AgentCommission::where('status', 'pending')->count() - $readyQ()->count(),
                'ready' => $readyQ()->count(),
                'approved' => AgentCommission::where('status', 'approved')->count(),
                'paid' => AgentCommission::where('status', 'paid')->count(),
                'void' => AgentCommission::where('status', 'void')->count(),
            ],
            'hold_days' => (int) Setting::get('agent_program')['hold_days'],
        ]);
    }

    public function approve(Request $request)
    {
        $data = $request->validate(['ids' => ['required', 'array', 'max:500'], 'ids.*' => ['integer']]);
        $n = $this->svc->approve($data['ids'], $request->user());
        ActivityLog::record('commission.approved', null, "อนุมัติค่าคอม $n รายการ", ['ids' => $data['ids']]);

        return response()->json(['approved' => $n]);
    }

    public function void(Request $request, AgentCommission $commission)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:200']]);
        $this->svc->void($commission, $data['reason']);
        ActivityLog::record('commission.voided', $commission->booking, "ยกเลิกค่าคอม: {$data['reason']}");

        return response()->json(['commission' => $commission->fresh(['agent', 'booking.vehicle'])->toAdminArray()]);
    }

    public function payouts(Request $request)
    {
        $q = AgentPayout::with('agent')->withCount('commissions')->latest('period')->latest('id');
        if ($period = $request->input('period')) {
            $q->where('period', $period);
        }
        $full = $this->canSeeAccount($request);

        return response()->json([
            'payouts' => $q->limit(200)->get()->map(fn (AgentPayout $p) => $p->toAdminArray($full))->values(),
            'unassigned' => [
                'count' => AgentCommission::where('status', 'approved')->whereNull('payout_id')->count(),
                'amount' => (int) AgentCommission::where('status', 'approved')->whereNull('payout_id')->sum('amount'),
            ],
            'wht_rate' => AgentPayout::WHT_RATE,
        ]);
    }

    public function createPayouts(Request $request)
    {
        $data = $request->validate(['period' => ['required', 'date_format:Y-m']]);
        $made = $this->svc->buildPayouts($data['period'], $request->user());
        if ($made->isEmpty()) {
            return response()->json(['message' => 'ไม่มีค่าคอมที่อนุมัติแล้วรอเข้ารอบจ่าย'], 422);
        }
        ActivityLog::record('payout.created', null, "สร้างรอบจ่ายค่าคอม {$data['period']} · {$made->count()} agent · ".number_format($made->sum('gross')).' บาท');

        return $this->payouts($request->merge(['period' => $data['period']]));
    }

    public function markPaid(Request $request, AgentPayout $payout)
    {
        $data = $request->validate(['transfer_ref' => ['required', 'string', 'max:60']]);
        $p = $this->svc->markPaid($payout, $data['transfer_ref'], $request->user());
        ActivityLog::record('payout.paid', $p->agent, "โอนค่าคอม {$p->agent->code} รอบ {$p->period} · สุทธิ ".number_format($p->net, 2).' บาท', ['ref' => $data['transfer_ref']]);

        return response()->json(['payout' => $p->fresh('agent')->loadCount('commissions')->toAdminArray($this->canSeeAccount($request))]);
    }

    /** Payout statement (PDF/Excel): each commission plus the withholding-tax figures for the 50 ทวิ certificate. */
    public function exportPayout(Request $request, AgentPayout $payout, ReportExporter $exporter)
    {
        $request->validate(['format' => ['required', Rule::in(['pdf', 'xlsx', 'csv'])]]);
        $payout->load('agent', 'commissions.booking.vehicle');
        $a = $payout->agent;
        $rows = $payout->commissions->map(fn (AgentCommission $c) => [
            'code' => $c->booking?->code,
            'date' => $c->booking?->pickup_at?->timezone(config('app.timezone'))->format('d/m/Y'),
            'customer' => $c->booking?->customer_name,
            'vehicle' => $c->booking?->vehicle?->name,
            'base' => $c->base_amount,
            'rate' => rtrim(rtrim(number_format($c->rate, 2), '0'), '.').'%',
            'amount' => $c->amount,
        ])->values();
        $table = [
            'title' => "ใบสรุปค่าคอมมิชชั่น {$a->code} {$a->name} รอบ {$payout->period}",
            'subtitle' => 'เลขผู้เสียภาษี '.($a->tax_id ?: '-').' · ค่าคอมรวม '.number_format($payout->gross, 2).' · หัก ณ ที่จ่าย '.AgentPayout::WHT_RATE.'% '.number_format($payout->withholding_tax, 2).' · โอนสุทธิ '.number_format($payout->net, 2).' บาท',
            'sheet' => 'Commission',
            'columns' => [
                ['key' => 'code', 'label' => 'เลขที่จอง', 'type' => 'text'], ['key' => 'date', 'label' => 'วันเดินทาง', 'type' => 'text'],
                ['key' => 'customer', 'label' => 'ลูกค้า', 'type' => 'text'], ['key' => 'vehicle', 'label' => 'รถ', 'type' => 'text'],
                ['key' => 'base', 'label' => 'ยอดที่ลูกค้าจ่าย', 'type' => 'money'], ['key' => 'rate', 'label' => 'อัตรา', 'type' => 'text'],
                ['key' => 'amount', 'label' => 'ค่าคอม', 'type' => 'money'],
            ],
            'rows' => $rows->all(),
            'totals' => ['code' => 'รวม '.$rows->count().' งาน', 'base' => $rows->sum('base'), 'amount' => $payout->gross],
        ];
        ActivityLog::record('payout.exported', $a, "ใบสรุปค่าคอม {$a->code} รอบ {$payout->period}");

        return $exporter->download($table, $request->query('format'), "ap756-commission-{$a->code}-{$payout->period}");
    }

    public function updateProgram(Request $request)
    {
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'default_rate' => ['required', 'numeric', 'min:0', 'max:50'],
            'hold_days' => ['required', 'integer', 'min:0', 'max:60'],
            'cookie_days' => ['required', 'integer', 'min:1', 'max:90'],
        ]);
        Setting::put('agent_program', $data, $request->user()->id);
        ActivityLog::record('agent.program_updated', null, 'แก้ไขการตั้งค่า Agent Program', $data);

        return response()->json(['program' => Setting::get('agent_program')]);
    }
}
