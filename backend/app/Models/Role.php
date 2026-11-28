<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Role extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['permissions' => 'array', 'is_system' => 'boolean'];
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    /** Every permission key defined in config/rbac.php. */
    public static function catalogue(): array
    {
        return collect(config('rbac.groups'))->flatMap(fn ($g) => array_keys($g['permissions']))->values()->all();
    }

    /** Effective permissions ('*' expands to the full catalogue). */
    public function effectivePermissions(): array
    {
        $perms = $this->permissions ?? [];

        return in_array('*', $perms, true) ? self::catalogue() : array_values(array_intersect($perms, self::catalogue()));
    }

    public function isSuperAdmin(): bool
    {
        return in_array('*', $this->permissions ?? [], true);
    }
}
