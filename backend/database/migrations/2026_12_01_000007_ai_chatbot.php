<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * AI chatbot for the Omnichannel inbox:
 *  - conversations.bot_enabled: the bot answers this thread until staff take over;
 *  - omni_messages.sender: who wrote an outgoing message (staff, bot or the system);
 *  - bookings.source / conversation_id: bookings the bot creates from a chat;
 *  - tickets: work for staff — a paid chat order to process, or a hand-off from the bot.
 */
return new class extends Migration
{
    private const ROLE_PERMS = [
        'manager' => ['omni.tickets'],
        'sales' => ['omni.tickets'],
        'dispatcher' => ['omni.tickets'],
    ];

    public function up(): void
    {
        Schema::table('conversations', function (Blueprint $table) {
            $table->boolean('bot_enabled')->default(true);
            $table->string('bot_paused_reason', 200)->nullable();
        });

        Schema::table('omni_messages', function (Blueprint $table) {
            $table->string('sender', 8)->nullable(); // customer | staff | bot | system
        });
        DB::table('omni_messages')->where('direction', 'in')->update(['sender' => 'customer']);
        DB::table('omni_messages')->where('direction', 'out')->whereNotNull('user_id')->update(['sender' => 'staff']);
        DB::table('omni_messages')->where('direction', 'out')->whereNull('user_id')->update(['sender' => 'system']);

        Schema::table('bookings', function (Blueprint $table) {
            $table->string('source', 8)->default('web'); // web | chat | admin
            $table->foreignId('conversation_id')->nullable()->constrained()->nullOnDelete();
        });

        Schema::create('tickets', function (Blueprint $table) {
            $table->id();
            $table->string('type', 12);                    // new_order | handoff
            $table->string('status', 12)->default('open'); // open | in_progress | done
            $table->foreignId('booking_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('conversation_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title', 200);
            $table->text('detail')->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('closed_at')->nullable();
            $table->timestampsTz();
            $table->index(['status', 'created_at']);
        });
        // One "new order" ticket per booking, even if the payment webhook arrives twice.
        DB::statement("create unique index tickets_new_order_booking_unique on tickets (booking_id) where type = 'new_order'");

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
        Schema::dropIfExists('tickets');
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('conversation_id');
            $table->dropColumn('source');
        });
        Schema::table('omni_messages', fn (Blueprint $table) => $table->dropColumn('sender'));
        Schema::table('conversations', fn (Blueprint $table) => $table->dropColumn(['bot_enabled', 'bot_paused_reason']));
        foreach (self::ROLE_PERMS as $key => $remove) {
            $role = DB::table('roles')->where('key', $key)->first();
            if ($role) {
                $perms = json_decode($role->permissions ?? '[]', true) ?: [];
                DB::table('roles')->where('id', $role->id)->update(['permissions' => json_encode(array_values(array_diff($perms, $remove)))]);
            }
        }
    }
};
