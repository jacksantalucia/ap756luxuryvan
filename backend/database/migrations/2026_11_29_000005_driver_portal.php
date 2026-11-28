<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Driver Portal: driver accounts, job offers, trip progress & evidence, timesheets, driver expenses. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('drivers', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable()->unique()->after('id')->constrained()->nullOnDelete();
            $table->boolean('is_available')->default(true)->after('status'); // "พร้อมรับงาน" switch
        });

        // Tokens are bound to one portal: back office or driver.
        Schema::table('admin_tokens', function (Blueprint $table) {
            $table->string('guard', 10)->default('admin')->after('user_id')->index();
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->string('driver_response', 10)->nullable()->after('assigned_at'); // pending | accepted | declined | expired
            $table->timestampTz('offer_expires_at')->nullable()->after('driver_response');
            $table->jsonb('declined_driver_ids')->default('[]')->after('offer_expires_at');
            $table->string('trip_status', 16)->nullable()->after('declined_driver_ids'); // started | arrived | picked_up | dropped_off | closed
            $table->unsignedInteger('odometer_start')->nullable();
            $table->unsignedInteger('odometer_end')->nullable();
        });
        // Trips assigned before the portal existed count as accepted.
        DB::table('bookings')->whereNotNull('driver_id')->update(['driver_response' => 'accepted']);

        Schema::create('trip_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained()->cascadeOnDelete();
            $table->foreignId('driver_id')->nullable()->constrained()->nullOnDelete();
            $table->string('status', 16);
            $table->decimal('lat', 10, 7)->nullable();
            $table->decimal('lng', 10, 7)->nullable();
            $table->unsignedInteger('odometer')->nullable();
            $table->string('note')->nullable();
            $table->timestampTz('created_at')->useCurrent();
        });

        Schema::create('trip_media', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained()->cascadeOnDelete();
            $table->foreignId('driver_id')->nullable()->constrained()->nullOnDelete();
            $table->string('kind', 12); // cabin | luggage | dropoff | signature | other
            $table->string('path');
            $table->string('mime', 40);
            $table->unsignedInteger('size');
            $table->decimal('lat', 10, 7)->nullable();
            $table->decimal('lng', 10, 7)->nullable();
            $table->timestampTz('taken_at')->nullable();
            $table->timestampTz('created_at')->useCurrent();
        });

        Schema::table('expenses', function (Blueprint $table) {
            $table->string('status', 10)->default('approved')->index()->after('category'); // pending | approved | rejected
            $table->boolean('from_driver')->default(false)->after('status');
            $table->decimal('liters', 7, 2)->nullable()->after('withholding_tax');
            $table->unsignedInteger('odometer')->nullable()->after('liters');
            $table->string('receipt_path')->nullable()->after('receipt_no');
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('reviewed_at')->nullable();
            $table->string('reject_reason')->nullable();
        });

        Schema::create('work_days', function (Blueprint $table) {
            $table->id();
            $table->foreignId('driver_id')->constrained()->cascadeOnDelete();
            $table->date('work_date');
            $table->timestampTz('clock_in')->nullable();
            $table->timestampTz('clock_out')->nullable();
            $table->foreignId('vehicle_id')->nullable()->constrained()->nullOnDelete();
            $table->string('plate_no', 20)->nullable();
            $table->unsignedInteger('regular_minutes')->default(0);
            $table->unsignedInteger('ot_minutes')->default(0);
            $table->unsignedInteger('ot_amount')->default(0);
            $table->unsignedInteger('allowance')->default(0);
            $table->string('status', 10)->default('open'); // open | pending | approved | rejected
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('reviewed_at')->nullable();
            $table->string('reject_reason')->nullable();
            $table->foreignId('expense_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->unique(['driver_id', 'work_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('work_days');
        Schema::table('expenses', function (Blueprint $table) {
            $table->dropConstrainedForeignId('reviewed_by');
            $table->dropColumn(['status', 'from_driver', 'liters', 'odometer', 'receipt_path', 'reviewed_at', 'reject_reason']);
        });
        Schema::dropIfExists('trip_media');
        Schema::dropIfExists('trip_events');
        Schema::table('bookings', fn (Blueprint $t) => $t->dropColumn(['driver_response', 'offer_expires_at', 'declined_driver_ids', 'trip_status', 'odometer_start', 'odometer_end']));
        Schema::table('admin_tokens', fn (Blueprint $t) => $t->dropColumn('guard'));
        Schema::table('drivers', function (Blueprint $table) {
            $table->dropConstrainedForeignId('user_id');
            $table->dropColumn('is_available');
        });
    }
};
