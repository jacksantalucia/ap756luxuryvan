<?php

namespace App\Services;

use App\Models\Agent;
use App\Models\AgentCommission;
use App\Models\AgentPayout;
use App\Models\Booking;
use App\Models\Expense;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Agent Program rules:
 *  - a booking made through an active agent's link/code is tagged with the agent and the rate at that time;
 *  - when the customer pays, a pending commission = rate × what the customer actually paid;
 *  - a cancelled/expired booking voids it; a completed trip makes it approvable after the hold days;
 *  - approved commissions are paid once a month per agent, less 3% withholding tax, and recorded as an expense.
 */
class AgentCommissions
{
    /** An active agent for a referral code, accepting "AG-0012", "ag0012" or "0012". */
    public function resolve(?string $ref): ?Agent
    {
        $digits = preg_replace('/\D/', '', (string) $ref);
        if ($digits === '' || ! Setting::get('agent_program')['enabled']) {
            return null;
        }

        return Agent::where('status', 'active')->where('code', sprintf('AG-%04d', (int) $digits))->first();
    }

    /** Tags a new website booking with the referring agent. Returns the agent, or null when the code does not apply. */
    public function attach(Booking $b, ?string $ref): ?Agent
    {
        $agent = $this->resolve($ref);
        // No self-referral: the agent's own phone number cannot earn commission.
        if (! $agent || Agent::phoneKey($agent->phone) === Agent::phoneKey($b->phone)) {
            return null;
        }
        $b->update(['agent_id' => $agent->id, 'agent_rate' => $agent->effectiveRate(), 'source' => 'agent']);

        return $agent;
    }

    /** Staff set or remove the agent of a booking. A paid-out commission cannot move. */
    public function assign(Booking $b, ?Agent $agent): void
    {
        $paid = AgentCommission::where('booking_id', $b->id)->where('status', 'paid')->exists();
        if ($paid) {
            abort(response()->json(['message' => 'ค่าคอมของการจองนี้จ่ายไปแล้ว เปลี่ยน agent ไม่ได้'], 422));
        }
        if ($agent && $agent->status !== 'active') {
            abort(response()->json(['message' => 'agent นี้ยังไม่ได้ใช้งาน'], 422));
        }
        $b->update($agent
            ? ['agent_id' => $agent->id, 'agent_rate' => $agent->effectiveRate(), 'source' => $b->source === 'web' ? 'agent' : $b->source]
            : ['agent_id' => null, 'agent_rate' => null, 'source' => $b->source === 'agent' ? 'web' : $b->source]);
    }

    /** Brings the booking's commission in line with its agent, payments and status. Safe to call repeatedly. */
    public function sync(Booking $b): ?AgentCommission
    {
        $c = AgentCommission::where('booking_id', $b->id)->lockForUpdate()->first();
        $payoutId = $c?->payout_id;
        $c = $this->syncRow($b, $c);
        // It left a payout that was already prepared: that payout must no longer include its amount.
        if ($payoutId && $c->payout_id !== $payoutId && ($p = AgentPayout::whereKey($payoutId)->where('status', '!=', 'paid')->first())) {
            $this->recalculate($p);
        }

        return $c;
    }

    private function syncRow(Booking $b, ?AgentCommission $c): ?AgentCommission
    {
        if ($c?->status === 'paid') {
            return $c; // money already transferred: never change it here
        }

        if (! $b->agent_id) {
            $c?->update(['status' => 'void', 'void_reason' => 'นำ agent ออกจากการจอง', 'payout_id' => null]);

            return $c;
        }
        if (in_array($b->status, [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED], true)) {
            $c?->update(['status' => 'void', 'void_reason' => 'การจอง'.Booking::STATUS_LABELS[$b->status], 'payout_id' => null]);

            return $c;
        }
        $base = (int) $b->paid_amount;
        if ($base <= 0) {
            return $c;
        }

        $rate = (float) ($b->agent_rate ?? $b->agent?->effectiveRate() ?? Agent::defaultRate());
        $fields = ['agent_id' => $b->agent_id, 'base_amount' => $base, 'rate' => $rate, 'amount' => AgentCommission::amountFor($base, $rate)];
        if ($b->status === Booking::STATUS_COMPLETED && ! $c?->eligible_at) {
            $fields['eligible_at'] = now()->addDays((int) Setting::get('agent_program')['hold_days']);
        }

        if (! $c) {
            return AgentCommission::create($fields + ['booking_id' => $b->id, 'status' => 'pending']);
        }
        if ($c->status === 'approved' && $c->agent_id === $b->agent_id && $c->base_amount === $base) {
            return $c; // nothing changed since approval
        }
        // A changed amount or agent, or a revived booking, goes back for approval.
        $c->update($fields + ['status' => 'pending', 'void_reason' => null, 'approved_by' => null, 'approved_at' => null, 'payout_id' => null]);

        return $c;
    }

    /** Approves the given commissions that are past their hold time. Returns how many were approved. */
    public function approve(array $ids, User $by): int
    {
        return DB::transaction(function () use ($ids, $by) {
            $rows = AgentCommission::whereIn('id', $ids)->where('status', 'pending')
                ->whereNotNull('eligible_at')->where('eligible_at', '<=', now())->lockForUpdate()->get();
            foreach ($rows as $c) {
                $c->update(['status' => 'approved', 'approved_by' => $by->id, 'approved_at' => now()]);
            }

            return $rows->count();
        });
    }

    public function void(AgentCommission $c, string $reason): void
    {
        if (! in_array($c->status, ['pending', 'approved'], true) || $c->payout_id) {
            abort(response()->json(['message' => 'ยกเลิกได้เฉพาะค่าคอมที่ยังไม่เข้ารอบจ่าย'], 422));
        }
        $c->update(['status' => 'void', 'void_reason' => $reason]);
    }

    /** Groups approved commissions not yet in a payout into one payout per agent for the period (YYYY-MM). */
    public function buildPayouts(string $period, User $by): Collection
    {
        return DB::transaction(function () use ($period, $by) {
            $groups = AgentCommission::where('status', 'approved')->whereNull('payout_id')->lockForUpdate()->get()->groupBy('agent_id');
            $made = collect();
            foreach ($groups as $agentId => $rows) {
                $payout = AgentPayout::firstOrNew(['agent_id' => $agentId, 'period' => $period]);
                if ($payout->exists && $payout->status === 'paid') {
                    continue; // this month was already transferred; these wait for the next period
                }
                $payout->fill(['gross' => 0, 'withholding_tax' => 0, 'net' => 0, 'status' => 'draft', 'created_by' => $payout->created_by ?? $by->id])->save();
                AgentCommission::whereIn('id', $rows->pluck('id'))->update(['payout_id' => $payout->id]);
                $made->push($this->recalculate($payout));
            }

            return $made;
        });
    }

    public function recalculate(AgentPayout $p): AgentPayout
    {
        $gross = (int) AgentCommission::where('payout_id', $p->id)->sum('amount');
        $wht = round($gross * AgentPayout::WHT_RATE / 100, 2);
        $p->update(['gross' => $gross, 'withholding_tax' => $wht, 'net' => round($gross - $wht, 2)]);

        return $p;
    }

    /** Records the bank transfer: commissions become paid and the payout is booked as an expense. */
    public function markPaid(AgentPayout $p, ?string $ref, User $by): AgentPayout
    {
        return DB::transaction(function () use ($p, $ref, $by) {
            $p = AgentPayout::whereKey($p->id)->lockForUpdate()->firstOrFail();
            if ($p->status === 'paid') {
                return $p;
            }
            $p->loadMissing('agent');
            $this->recalculate($p); // pay exactly the commissions that are in it now
            abort_if($p->gross <= 0, 422, 'รอบจ่ายนี้ไม่มีค่าคอมเหลือแล้ว');
            $expense = Expense::create([
                'spent_on' => now()->toDateString(),
                'category' => 'commission',
                'status' => 'approved',
                'description' => "ค่าคอมมิชชั่น {$p->agent->code} {$p->agent->name} รอบ {$p->period}",
                'amount' => $p->gross,
                'withholding_tax' => (int) round($p->withholding_tax),
                'vendor' => $p->agent->name,
                'receipt_no' => $ref,
                'created_by' => $by->id,
            ]);
            AgentCommission::where('payout_id', $p->id)->update(['status' => 'paid']);
            $p->update(['status' => 'paid', 'paid_at' => now(), 'transfer_ref' => $ref, 'expense_id' => $expense->id]);

            return $p;
        });
    }
}
