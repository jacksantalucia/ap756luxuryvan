<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * First IT Admin account, from ADMIN_SEED_EMAIL / ADMIN_SEED_PASSWORD in .env.
 * Without a password in .env, a random one is generated and printed once, and
 * the account must change it at first login.
 */
class AdminUserSeeder extends Seeder
{
    public function run(): void
    {
        $email = Str::lower(env('ADMIN_SEED_EMAIL', 'admin@ap756.local'));
        if (User::where('email', $email)->exists()) {
            return;
        }

        $password = env('ADMIN_SEED_PASSWORD');
        $generated = ! $password;
        $password = $password ?: Str::password(16, true, true, false);

        User::create([
            'name' => 'IT Admin',
            'email' => $email,
            'password' => $password,
            'role_id' => Role::where('key', 'it_admin')->value('id'),
            'is_active' => true,
            'must_change_password' => $generated,
        ]);

        $this->command?->info("Admin account: {$email}");
        if ($generated) {
            $this->command?->warn("Temporary password (shown once): {$password}");
        }
    }
}
