<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Thailand is right-hand drive: move the driver to the last (right-hand) seat of
 * its row in every stored seat layout, keeping the other seats' order.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->move(right: true);
    }

    public function down(): void
    {
        $this->move(right: false);
    }

    private function move(bool $right): void
    {
        foreach (DB::table('vehicles')->get(['id', 'seat_layout']) as $v) {
            $layout = json_decode($v->seat_layout, true) ?: [];
            foreach ($layout as $i => $row) {
                $driver = array_values(array_filter($row, fn ($s) => ($s['t'] ?? null) === 'driver'));
                if (! $driver) {
                    continue;
                }
                $others = array_values(array_filter($row, fn ($s) => ($s['t'] ?? null) !== 'driver'));
                $layout[$i] = $right ? [...$others, ...$driver] : [...$driver, ...$others];
            }
            DB::table('vehicles')->where('id', $v->id)->update(['seat_layout' => json_encode($layout, JSON_UNESCAPED_UNICODE)]);
        }
    }
};
