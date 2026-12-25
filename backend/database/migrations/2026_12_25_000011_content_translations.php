<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** English and Chinese of the website content staff write. Only adds empty columns; the Thai content is not touched. */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['vehicles', 'cms_items'] as $table) {
            Schema::table($table, fn (Blueprint $t) => $t->json('translations')->nullable());
        }
    }

    public function down(): void
    {
        foreach (['vehicles', 'cms_items'] as $table) {
            Schema::table($table, fn (Blueprint $t) => $t->dropColumn('translations'));
        }
    }
};
