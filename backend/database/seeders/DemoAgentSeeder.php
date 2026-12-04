<?php

namespace Database\Seeders;

use App\Models\Agent;
use App\Models\AgentCommission;
use App\Models\Booking;
use App\Services\AgentCommissions;
use Illuminate\Database\Seeder;

/**
 * DEMO only: sample agents for the Agent Program pages — two approved, one company with its own
 * rate, and two applications waiting for approval. Tags some existing paid demo bookings with
 * those agents so the commission list has rows in every status. Demo agents use 0-99-xxx phone
 * numbers; running it again adds nothing.
 *
 *   php artisan db:seed --class=DemoAgentSeeder     (local / demo database only)
 */
class DemoAgentSeeder extends Seeder
{
    private const AGENTS = [
        ['type' => 'company', 'name' => 'บจก. สยามฮอลิเดย์ทัวร์ (ตัวอย่าง)', 'contact_name' => 'คุณเอก', 'phone' => '0990000101', 'rate' => 12, 'status' => 'active', 'bank' => 'กสิกรไทย'],
        ['type' => 'person', 'name' => 'สมศักดิ์ ใจดี (ตัวอย่าง)', 'contact_name' => null, 'phone' => '0990000102', 'rate' => null, 'status' => 'active', 'bank' => 'ไทยพาณิชย์'],
        ['type' => 'person', 'name' => 'นภา ศรีสุข (ตัวอย่าง)', 'contact_name' => null, 'phone' => '0990000103', 'rate' => null, 'status' => 'active', 'bank' => 'กรุงเทพ'],
        ['type' => 'person', 'name' => 'ธนพล วงศ์ใหญ่ (ตัวอย่าง)', 'contact_name' => null, 'phone' => '0990000104', 'rate' => null, 'status' => 'pending', 'bank' => 'กรุงไทย'],
        ['type' => 'company', 'name' => 'หจก. ทราเวลมายด์ (ตัวอย่าง)', 'contact_name' => 'คุณมาลี', 'phone' => '0990000105', 'rate' => null, 'status' => 'pending', 'bank' => 'กสิกรไทย'],
    ];

    public function run(): void
    {
        if (app()->isProduction()) {
            $this->command?->error('Demo data is not added in production.');

            return;
        }
        if (Agent::where('phone', 'like', '0990000%')->exists()) {
            $this->command?->info('Demo agents already exist.');

            return;
        }

        $active = [];
        foreach (self::AGENTS as $i => $a) {
            $agent = Agent::create([
                'type' => $a['type'], 'name' => $a['name'], 'contact_name' => $a['contact_name'], 'phone' => $a['phone'],
                'email' => null, 'tax_id' => sprintf('0105%09d', 560000 + $i), 'address' => 'ที่อยู่ตัวอย่าง กรุงเทพฯ',
                'bank_name' => $a['bank'], 'bank_account_no' => sprintf('12345%05d', $i + 1), 'bank_account_name' => $a['name'],
                'commission_rate' => $a['rate'], 'status' => $a['status'], 'accepted_terms_at' => now()->subDays(40 - $i),
                'code' => $a['status'] === 'active' ? Agent::nextCode() : null,
                'approved_at' => $a['status'] === 'active' ? now()->subDays(35 - $i) : null,
            ]);
            if ($a['status'] === 'active') {
                $active[] = $agent;
            }
        }

        // Tag recent paid bookings without an agent: roughly one in four.
        $svc = app(AgentCommissions::class);
        $bookings = Booking::whereNull('agent_id')->where('paid_amount', '>', 0)
            ->whereNotIn('status', [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED])
            ->where('created_at', '>=', now()->subDays(60))->orderBy('id')->get()
            ->filter(fn (Booking $b) => $b->id % 4 === 0)->take(24)->values();

        foreach ($bookings as $n => $b) {
            $agent = $active[$n % count($active)];
            $b->forceFill(['agent_id' => $agent->id, 'agent_rate' => $agent->effectiveRate(), 'source' => 'agent'])->saveQuietly();
            $c = $svc->sync($b->fresh());
            // Completed trips: most are past the hold time, some already approved.
            if ($c && $b->status === Booking::STATUS_COMPLETED) {
                $c->update(['eligible_at' => $n % 3 === 0 ? now()->addDays(3) : now()->subDays(1 + $n)]);
                if ($n % 5 === 1) {
                    $c->update(['status' => 'approved', 'approved_at' => now()->subDay()]);
                }
            }
        }

        $this->command?->info(count(self::AGENTS).' demo agents, '.AgentCommission::count().' commissions.');
    }
}
