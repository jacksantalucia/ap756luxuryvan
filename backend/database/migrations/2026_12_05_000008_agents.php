<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Agent Program (phase 1): people and companies who refer customers with a link or code.
 *  - agents: applications from the website, approved by staff; each gets a code (AG-0001);
 *  - bookings.agent_id / agent_rate: who referred the booking and the rate at booking time;
 *  - agent_commissions: one row per booking: pending → approved → paid, or void;
 *  - agent_payouts: one monthly payout per agent, 3% withholding tax.
 */
return new class extends Migration
{
    private const ROLE_PERMS = [
        'manager' => ['agents.view', 'agents.manage', 'commissions.approve'],
        'sales' => ['agents.view'],
        'accountant' => ['agents.view', 'commissions.pay'],
    ];

    public function up(): void
    {
        Schema::create('agents', function (Blueprint $table) {
            $table->id();
            $table->string('code', 12)->nullable()->unique();      // AG-0001, set on approval
            $table->string('type', 8)->default('person');         // person | company
            $table->string('name');
            $table->string('contact_name')->nullable();
            $table->string('phone', 20)->index();
            $table->string('email')->nullable();
            $table->string('line_id', 60)->nullable();
            $table->string('tax_id', 20)->nullable();
            $table->string('address', 500)->nullable();
            $table->string('bank_name', 60)->nullable();
            $table->text('bank_account_no')->nullable();           // encrypted
            $table->string('bank_account_name')->nullable();
            $table->decimal('commission_rate', 5, 2)->nullable(); // null = program default
            $table->string('status', 10)->default('pending')->index(); // pending | active | suspended | rejected
            $table->string('note', 500)->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('approved_at')->nullable();
            $table->timestampTz('accepted_terms_at')->nullable();
            $table->timestamps();
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->foreignId('agent_id')->nullable()->constrained()->nullOnDelete();
            $table->decimal('agent_rate', 5, 2)->nullable();
        });

        Schema::create('agent_payouts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('agent_id')->constrained()->cascadeOnDelete();
            $table->char('period', 7);                             // YYYY-MM
            $table->unsignedInteger('gross');                      // THB
            $table->decimal('withholding_tax', 10, 2);
            $table->decimal('net', 10, 2);
            $table->string('status', 8)->default('draft');         // draft | paid
            $table->timestampTz('paid_at')->nullable();
            $table->string('transfer_ref', 60)->nullable();
            $table->foreignId('expense_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['agent_id', 'period']);
        });

        Schema::create('agent_commissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('agent_id')->constrained()->cascadeOnDelete();
            $table->foreignId('booking_id')->unique()->constrained()->cascadeOnDelete();
            $table->unsignedInteger('base_amount');                // THB the customer paid
            $table->decimal('rate', 5, 2);
            $table->unsignedInteger('amount');                     // THB
            $table->string('status', 8)->default('pending')->index(); // pending | approved | paid | void
            $table->timestampTz('eligible_at')->nullable();        // trip completed + hold days
            $table->string('void_reason')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('approved_at')->nullable();
            $table->foreignId('payout_id')->nullable()->constrained('agent_payouts')->nullOnDelete();
            $table->timestamps();
        });

        foreach (self::ROLE_PERMS as $key => $add) {
            $role = DB::table('roles')->where('key', $key)->first();
            if ($role) {
                $perms = json_decode($role->permissions ?? '[]', true) ?: [];
                DB::table('roles')->where('id', $role->id)->update(['permissions' => json_encode(array_values(array_unique([...$perms, ...$add])))]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('agent_commissions');
        Schema::dropIfExists('agent_payouts');
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('agent_id');
            $table->dropColumn('agent_rate');
        });
        Schema::dropIfExists('agents');
        foreach (self::ROLE_PERMS as $key => $remove) {
            $role = DB::table('roles')->where('key', $key)->first();
            if ($role) {
                $perms = json_decode($role->permissions ?? '[]', true) ?: [];
                DB::table('roles')->where('id', $role->id)->update(['permissions' => json_encode(array_values(array_diff($perms, $remove)))]);
            }
        }
    }
};
