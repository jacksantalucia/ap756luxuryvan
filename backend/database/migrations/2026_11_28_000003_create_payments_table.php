<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained()->cascadeOnDelete();
            $table->string('provider', 16)->default('beam');
            $table->string('method', 16);                       // card | qr_promptpay
            $table->string('plan', 16);                         // deposit | full
            $table->unsignedBigInteger('amount_satang');
            $table->string('reference_id')->unique();           // sent to Beam as order.referenceId
            $table->string('payment_link_id')->nullable()->index();
            $table->text('checkout_url')->nullable();
            $table->string('charge_id')->nullable();
            $table->string('status', 16)->default('pending')->index(); // pending | paid | failed | expired
            $table->timestampTz('paid_at')->nullable();
            $table->jsonb('raw')->nullable();                   // last webhook payload
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
