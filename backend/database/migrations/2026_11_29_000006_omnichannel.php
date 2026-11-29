<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Omnichannel: one inbox for LINE OA, Messenger, WhatsApp, WeChat, SMS and
 * phone calls, plus automatic customer notifications on booking events.
 * Channels are not connected to the real platforms yet: outgoing messages are
 * stored with delivery "simulated" until a gateway is configured.
 */
return new class extends Migration
{
    private const ROLE_PERMS = [
        'manager' => ['omni.view', 'omni.reply', 'omni.manage'],
        'sales' => ['omni.view', 'omni.reply'],
        'dispatcher' => ['omni.view', 'omni.reply'],
    ];

    public function up(): void
    {
        Schema::create('conversations', function (Blueprint $table) {
            $table->id();
            $table->string('channel', 12);                 // line | facebook | whatsapp | wechat | sms | phone
            $table->string('external_id', 120);            // the user's id on that platform (phone number for sms/phone)
            $table->string('display_name', 120);
            $table->string('phone', 20)->nullable();
            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('booking_id')->nullable()->constrained()->nullOnDelete();
            $table->string('status', 10)->default('open'); // open | pending | closed
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('unread')->default(0);
            $table->timestampTz('last_message_at')->nullable()->index();
            $table->string('last_preview', 200)->nullable();
            $table->timestampsTz();
            $table->unique(['channel', 'external_id']);
            $table->index(['status', 'last_message_at']);
        });

        Schema::create('omni_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained()->cascadeOnDelete();
            $table->string('direction', 3);                // in | out
            $table->string('kind', 12)->default('text');   // text | notification | note
            $table->text('body');
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('booking_id')->nullable()->constrained()->nullOnDelete();
            $table->string('event', 30)->nullable();       // notification event key
            $table->string('delivery', 12);                // received | simulated | sent | failed | logged
            $table->string('error')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['booking_id', 'event']);
        });

        // Give the new permissions to the built-in roles that answer customers.
        foreach (self::ROLE_PERMS as $key => $add) {
            $role = DB::table('roles')->where('key', $key)->first();
            if (! $role) {
                continue;
            }
            $perms = json_decode($role->permissions ?? '[]', true) ?: [];
            DB::table('roles')->where('id', $role->id)->update(['permissions' => json_encode(array_values(array_unique([...$perms, ...$add])))]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('omni_messages');
        Schema::dropIfExists('conversations');
        foreach (self::ROLE_PERMS as $key => $remove) {
            $role = DB::table('roles')->where('key', $key)->first();
            if ($role) {
                $perms = json_decode($role->permissions ?? '[]', true) ?: [];
                DB::table('roles')->where('id', $role->id)->update(['permissions' => json_encode(array_values(array_diff($perms, $remove)))]);
            }
        }
    }
};
