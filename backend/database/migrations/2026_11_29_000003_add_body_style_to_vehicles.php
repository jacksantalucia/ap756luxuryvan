<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Body style drives the shape of the CSS 3D model: van (high roof) or mpv (Alphard-like). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->string('body_style', 8)->default('mpv')->after('color');
        });
        DB::table('vehicles')->whereIn('slug', ['mercedes-benz-sprinter', 'toyota-majesty'])->update(['body_style' => 'van']);
    }

    public function down(): void
    {
        Schema::table('vehicles', fn (Blueprint $table) => $table->dropColumn('body_style'));
    }
};
