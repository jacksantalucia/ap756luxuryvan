<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicles', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('brand');
            $table->string('model');
            $table->string('tagline')->nullable();
            $table->text('description')->nullable();
            $table->unsignedSmallInteger('seats');          // passenger seats (excl. driver)
            $table->unsignedSmallInteger('luggage');        // large suitcases
            $table->string('color', 16)->default('#f2f2f5'); // body color for the 3D render
            $table->string('badge')->nullable();

            // Pricing (THB, whole baht)
            $table->unsignedInteger('base_fare');           // one-way transfer, covers included_km
            $table->unsignedSmallInteger('included_km')->default(20);
            $table->unsignedSmallInteger('price_per_km');
            $table->unsignedInteger('hourly_rate');
            $table->unsignedSmallInteger('min_hours')->default(4);
            $table->unsignedInteger('daily_rate');          // 10 hours / day

            $table->jsonb('amenities')->default('[]');      // ["Wi-Fi", "น้ำดื่ม", ...]
            $table->jsonb('seat_layout')->default('[]');    // rows of seats for the interior viewer
            $table->decimal('rating', 2, 1)->default(4.9);
            $table->boolean('is_active')->default(true);
            $table->unsignedSmallInteger('sort')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicles');
    }
};
