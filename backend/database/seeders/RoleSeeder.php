<?php

namespace Database\Seeders;

use App\Models\Role;
use Illuminate\Database\Seeder;

/** Creates the built-in roles. Existing roles keep the permissions edited in the User Matrix. */
class RoleSeeder extends Seeder
{
    public function run(): void
    {
        foreach (config('rbac.roles') as $key => $r) {
            Role::firstOrCreate(['key' => $key], [
                'name' => $r['name'],
                'description' => $r['description'],
                'permissions' => $r['permissions'],
                'is_system' => true,
            ]);
        }
    }
}
