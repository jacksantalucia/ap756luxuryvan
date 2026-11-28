<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Customers, drivers, order review / dispatch fields, expenses and CMS content. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('phone', 32)->unique();
            $table->string('email')->nullable();
            $table->string('line_id', 64)->nullable();
            $table->string('company')->nullable();
            $table->string('tax_id', 20)->nullable();          // for tax invoices
            $table->text('address')->nullable();
            $table->string('tier', 16)->default('regular');    // regular | vip | corporate
            $table->jsonb('tags')->default('[]');
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('drivers', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('nickname', 40)->nullable();
            $table->string('phone', 32);
            $table->string('line_id', 64)->nullable();
            $table->string('license_no', 40)->nullable();
            $table->date('license_expiry')->nullable();
            $table->foreignId('vehicle_id')->nullable()->constrained()->nullOnDelete(); // usual vehicle model
            $table->string('plate_no', 20)->nullable();
            $table->string('status', 16)->default('active');   // active | off | inactive
            $table->jsonb('languages')->default('["th"]');
            $table->decimal('rating', 2, 1)->default(5.0);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->foreignId('customer_id')->nullable()->after('vehicle_id')->constrained()->nullOnDelete();
            $table->foreignId('driver_id')->nullable()->after('customer_id')->constrained()->nullOnDelete();
            $table->timestampTz('assigned_at')->nullable();
            // Pricing confirmation: final_price overrides estimated_price once an admin reviews it.
            $table->string('price_status', 16)->default('estimated')->index(); // estimated | confirmed
            $table->unsignedInteger('final_price')->nullable();
            $table->jsonb('price_adjustments')->default('[]');
            $table->foreignId('confirmed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('confirmed_at')->nullable();
            $table->text('admin_note')->nullable();
            $table->string('cancel_reason')->nullable();
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->date('spent_on')->index();
            $table->string('category', 24)->index();            // fuel | toll | maintenance | salary | insurance | marketing | office | other
            $table->string('description');
            $table->unsignedInteger('amount');                   // THB, VAT included
            $table->unsignedInteger('vat_amount')->default(0);   // input VAT inside amount
            $table->unsignedInteger('withholding_tax')->default(0);
            $table->string('vendor')->nullable();
            $table->string('receipt_no', 40)->nullable();
            $table->foreignId('booking_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('driver_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('vehicle_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('settings', function (Blueprint $table) {
            $table->string('key', 60)->primary();
            $table->jsonb('value');
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('cms_items', function (Blueprint $table) {
            $table->id();
            $table->string('type', 16)->index();                 // announcement | promotion | faq
            $table->string('title');
            $table->text('body')->nullable();
            $table->string('link_url')->nullable();
            $table->string('image_url')->nullable();
            $table->timestampTz('starts_at')->nullable();
            $table->timestampTz('ends_at')->nullable();
            $table->boolean('is_published')->default(true);
            $table->unsignedSmallInteger('sort')->default(0);
            $table->timestamps();
        });

        // Link existing bookings to customer records (one per phone number).
        $rows = DB::table('bookings')->select('phone', DB::raw('max(customer_name) as name'), DB::raw('min(created_at) as first_at'))->groupBy('phone')->get();
        foreach ($rows as $r) {
            $id = DB::table('customers')->insertGetId(['name' => $r->name, 'phone' => $r->phone, 'tags' => '[]', 'created_at' => $r->first_at, 'updated_at' => now()]);
            DB::table('bookings')->where('phone', $r->phone)->update(['customer_id' => $id]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('cms_items');
        Schema::dropIfExists('settings');
        Schema::dropIfExists('expenses');
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('customer_id');
            $table->dropConstrainedForeignId('driver_id');
            $table->dropConstrainedForeignId('confirmed_by');
            $table->dropColumn(['assigned_at', 'price_status', 'final_price', 'price_adjustments', 'confirmed_at', 'admin_note', 'cancel_reason']);
        });
        Schema::dropIfExists('drivers');
        Schema::dropIfExists('customers');
    }
};
