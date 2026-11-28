<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([VehicleSeeder::class, RoleSeeder::class, AdminUserSeeder::class]);
        // Demo data for trying the back office: php artisan db:seed --class=DemoDataSeeder
    }
}
