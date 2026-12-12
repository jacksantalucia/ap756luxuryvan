<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Cash the driver collects from the customer, and handing it over to the company. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cash_handovers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('driver_id')->constrained()->cascadeOnDelete();
            $table->string('method', 16);                     // cash | bank_transfer
            $table->unsignedInteger('amount');                // what the driver collected (THB)
            $table->unsignedInteger('received')->nullable();  // what staff counted (THB)
            $table->string('status', 10)->default('pending')->index(); // pending | received | rejected
            $table->string('slip_path')->nullable();
            $table->string('reason')->nullable();             // why it was refused, or why the amount differs
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('reviewed_at')->nullable();
            $table->timestamps();
        });
        Schema::table('payments', function (Blueprint $table) {
            $table->foreignId('driver_id')->nullable()->constrained()->nullOnDelete(); // who took the cash
            $table->foreignId('cash_handover_id')->nullable()->constrained()->nullOnDelete();
        });
        Schema::table('bookings', function (Blueprint $table) {
            $table->string('uncollected_reason')->nullable(); // the driver closed the trip without the balance
        });
    }

    public function down(): void
    {
        Schema::table('bookings', fn (Blueprint $t) => $t->dropColumn('uncollected_reason'));
        Schema::table('payments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('cash_handover_id');
            $table->dropConstrainedForeignId('driver_id');
        });
        Schema::dropIfExists('cash_handovers');
    }
};
