<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bookings', function (Blueprint $table) {
            $table->id();
            $table->string('code', 16)->unique();               // AP-XXXXXX, shown to customers
            $table->foreignId('vehicle_id')->constrained()->restrictOnDelete();

            $table->string('customer_name');
            $table->string('phone', 32);
            $table->string('service_type', 16);                 // airport | business | private
            $table->string('rental_type', 16);                  // transfer | hourly | daily

            $table->string('pickup_address');
            $table->text('pickup_map_url')->nullable();
            $table->decimal('pickup_lat', 10, 7)->nullable();
            $table->decimal('pickup_lng', 10, 7)->nullable();
            $table->string('dropoff_address');
            $table->text('dropoff_map_url')->nullable();
            $table->decimal('dropoff_lat', 10, 7)->nullable();
            $table->decimal('dropoff_lng', 10, 7)->nullable();

            $table->timestampTz('pickup_at');
            $table->timestampTz('return_at')->nullable();       // end of rental for hourly/daily
            $table->unsignedSmallInteger('passengers');
            $table->text('note')->nullable();

            $table->decimal('distance_km', 8, 1)->nullable();
            $table->unsignedInteger('estimated_price');         // THB
            $table->jsonb('price_breakdown')->default('[]');
            $table->unsignedInteger('paid_amount')->default(0); // THB

            $table->string('status', 24)->default('pending_payment')->index();
            $table->timestamps();

            $table->index(['pickup_at', 'vehicle_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bookings');
    }
};
