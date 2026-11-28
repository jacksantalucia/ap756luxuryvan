<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** The "User Matrix": roles × permissions. */
class RoleController extends Controller
{
    public function index()
    {
        return response()->json([
            'groups' => collect(config('rbac.groups'))->map(fn ($g) => [
                'key' => $g['key'],
                'label' => $g['label'],
                'permissions' => collect($g['permissions'])->map(fn ($label, $key) => ['key' => $key, 'label' => $label])->values(),
            ]),
            'roles' => Role::withCount('users')->orderBy('id')->get()->map(fn (Role $r) => [
                'id' => $r->id,
                'key' => $r->key,
                'name' => $r->name,
                'description' => $r->description,
                'is_system' => $r->is_system,
                'is_super' => $r->isSuperAdmin(),
                'permissions' => $r->effectivePermissions(),
                'users_count' => $r->users_count,
            ]),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:200'],
            'permissions' => ['array'],
            'permissions.*' => ['string', Rule::in(Role::catalogue())],
        ]);
        $key = Str::slug($data['name'], '_') ?: 'role';
        $base = $key;
        for ($i = 2; Role::where('key', $key)->exists(); $i++) {
            $key = "{$base}_{$i}";
        }
        $role = Role::create(['key' => $key, 'name' => $data['name'], 'description' => $data['description'] ?? null, 'permissions' => array_values(array_unique($data['permissions'] ?? []))]);
        ActivityLog::record('role.created', $role, "สร้างบทบาท {$role->name}", ['permissions' => $role->permissions]);

        return response()->json(['id' => $role->id], 201);
    }

    public function update(Request $request, Role $role)
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:200'],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['string', Rule::in(Role::catalogue())],
        ]);
        if ($role->isSuperAdmin() && array_key_exists('permissions', $data)) {
            return response()->json(['message' => 'บทบาท IT Admin มีสิทธิ์ทั้งหมดเสมอ แก้ไขไม่ได้'], 422);
        }
        // Don't let an admin remove their own access to this screen by accident.
        if ($request->user()->role_id === $role->id && isset($data['permissions']) && ! in_array('roles.manage', $data['permissions'], true)) {
            return response()->json(['message' => 'ไม่สามารถถอดสิทธิ์ "แก้ไข User Matrix" ออกจากบทบาทของตัวเองได้'], 422);
        }

        $before = $role->permissions;
        if (isset($data['permissions'])) {
            $data['permissions'] = array_values(array_unique($data['permissions']));
        }
        $role->update($data);
        ActivityLog::record('role.updated', $role, "แก้ไขสิทธิ์บทบาท {$role->name}", [
            'added' => array_values(array_diff($role->permissions ?? [], $before ?? [])),
            'removed' => array_values(array_diff($before ?? [], $role->permissions ?? [])),
        ]);

        return response()->json(['ok' => true]);
    }

    public function destroy(Role $role)
    {
        if ($role->is_system || $role->users()->exists()) {
            return response()->json(['message' => 'ลบไม่ได้: เป็นบทบาทของระบบ หรือยังมีผู้ใช้ในบทบาทนี้'], 422);
        }
        $role->delete();
        ActivityLog::record('role.deleted', null, "ลบบทบาท {$role->name}");

        return response()->json(['ok' => true]);
    }
}
