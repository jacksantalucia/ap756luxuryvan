<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/** Secret part of the customer's booking link: the booking number alone no longer opens a booking. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bookings', fn (Blueprint $t) => $t->string('access_key', 40)->nullable());
        foreach (DB::table('bookings')->whereNull('access_key')->pluck('id') as $id) {
            DB::table('bookings')->where('id', $id)->update(['access_key' => Str::random(32)]);
        }
    }

    public function down(): void
    {
        Schema::table('bookings', fn (Blueprint $t) => $t->dropColumn('access_key'));
    }
};
