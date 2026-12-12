<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\AdminToken;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $q = User::with('role')->withCount(['tokens as active_sessions' => fn ($t) => $t->where('expires_at', '>', now())])->orderBy('name');
        if ($s = $request->query('q')) {
            $q->where(fn ($w) => $w->where('name', 'ilike', "%$s%")->orWhere('email', 'ilike', "%$s%"));
        }
        if ($r = $request->query('role_id')) {
            $q->where('role_id', $r);
        }

        return response()->json([
            'data' => $q->get()->map(fn (User $u) => $u->toAdminArray() + ['active_sessions' => $u->active_sessions]),
            'roles' => Role::orderBy('id')->get(['id', 'key', 'name']),
        ]);
    }

    public function store(Request $request)
    {
        $this->lowercaseEmail($request);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:160', Rule::unique('users', 'email')],
            'phone' => ['nullable', 'string', 'max:32'],
            'role_id' => ['required', 'exists:roles,id'],
        ]);
        $this->guardSuperRole($request, (int) $data['role_id']);
        $this->guardDriverRole((int) $data['role_id']);

        $temp = $this->tempPassword();
        $user = User::create($data + ['password' => $temp, 'must_change_password' => true, 'is_active' => true]);
        ActivityLog::record('user.created', $user, "สร้างผู้ใช้ {$user->email}", ['role_id' => $user->role_id]);

        // The temporary password is returned once, for the IT admin to hand over.
        return response()->json(['user' => $user->load('role')->toAdminArray(), 'temporary_password' => $temp], 201);
    }

    public function update(Request $request, User $user)
    {
        $this->guardSuperUser($request, $user);
        $this->lowercaseEmail($request);
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'email' => ['sometimes', 'email', 'max:160', Rule::unique('users', 'email')->ignore($user->id)],
            'phone' => ['nullable', 'string', 'max:32'],
            'role_id' => ['sometimes', 'exists:roles,id'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
        $me = $request->user();
        if ($user->id === $me->id && (isset($data['role_id']) && (int) $data['role_id'] !== $user->role_id || ($data['is_active'] ?? true) === false)) {
            return response()->json(['message' => 'ไม่สามารถเปลี่ยนสิทธิ์หรือระงับบัญชีของตัวเองได้'], 422);
        }
        if (isset($data['role_id'])) {
            $this->guardSuperRole($request, (int) $data['role_id']);
            if ((int) $data['role_id'] !== $user->role_id) {
                $this->guardDriverRole((int) $data['role_id']);
            }
        }
        if ($this->wouldRemoveLastSuperAdmin($user, $data)) {
            return response()->json(['message' => 'ต้องมี IT Admin ที่ใช้งานได้อย่างน้อย 1 คน'], 422);
        }

        $before = $user->only(array_keys($data));
        $user->update($data);
        if (($data['is_active'] ?? true) === false) {
            $user->tokens()->delete();
        }
        ActivityLog::record('user.updated', $user, "แก้ไขผู้ใช้ {$user->email}", ['before' => $before, 'after' => $user->only(array_keys($data))]);

        return response()->json(['user' => $user->load('role')->toAdminArray()]);
    }

    public function resetPassword(Request $request, User $user)
    {
        $this->guardSuperUser($request, $user);
        $temp = $this->tempPassword();
        $user->update(['password' => $temp, 'must_change_password' => true]);
        $user->tokens()->delete();
        ActivityLog::record('user.password_reset', $user, "รีเซ็ตรหัสผ่าน {$user->email}");

        return response()->json(['temporary_password' => $temp]);
    }

    public function revokeSessions(Request $request, User $user)
    {
        $this->guardSuperUser($request, $user);
        $n = $user->tokens()->delete();
        ActivityLog::record('user.sessions_revoked', $user, "บังคับออกจากระบบ {$user->email} ($n เซสชัน)");

        return response()->json(['revoked' => $n]);
    }

    public function sessions()
    {
        return response()->json(AdminToken::with('user:id,name,email')->where('expires_at', '>', now())->orderByDesc('last_used_at')->limit(100)->get()
            ->map(fn (AdminToken $t) => [
                'id' => $t->id,
                'user' => $t->user?->name,
                'email' => $t->user?->email,
                'ip' => $t->ip,
                'user_agent' => $t->user_agent,
                'last_used_at' => $t->last_used_at?->toIso8601String(),
                'expires_at' => $t->expires_at?->toIso8601String(),
            ]));
    }

    public function revokeSession(Request $request, AdminToken $token)
    {
        if ($token->user) {
            $this->guardSuperUser($request, $token->user);
        }
        $token->delete();
        ActivityLog::record('user.session_revoked', $token->user, 'ยกเลิกเซสชัน #'.$token->id);

        return response()->json(['ok' => true]);
    }

    private function tempPassword(): string
    {
        // Readable but strong: 4 groups of letters/digits.
        return collect(range(1, 4))->map(fn () => Str::password(4, true, true, false))->implode('-');
    }

    /** Only someone who is already a super admin may grant the super admin role. */
    private function guardSuperRole(Request $request, int $roleId): void
    {
        $role = Role::findOrFail($roleId);
        abort_if($role->isSuperAdmin() && ! $request->user()->role->isSuperAdmin(), 403, 'ไม่มีสิทธิ์มอบบทบาท IT Admin');
    }

    /** An IT Admin account can only be changed by another IT Admin (a password reset would hand it over). */
    private function guardSuperUser(Request $request, User $user): void
    {
        abort_if($user->role->isSuperAdmin() && ! $request->user()->role->isSuperAdmin(), 403, 'ไม่มีสิทธิ์แก้ไขบัญชี IT Admin');
    }

    /** Driver accounts must be linked to a driver record, so they are created from the drivers page. */
    private function guardDriverRole(int $roleId): void
    {
        abort_if(Role::whereKey($roleId)->value('key') === 'driver', 422, 'บัญชีคนขับให้สร้างที่เมนู "คนขับรถ" แล้วกดสร้างบัญชี Driver Portal');
    }

    /** Sign-in compares lowercase addresses; normalise before the "already used" check. */
    private function lowercaseEmail(Request $request): void
    {
        if (is_string($request->input('email'))) {
            $request->merge(['email' => Str::lower(trim($request->input('email')))]);
        }
    }

    private function wouldRemoveLastSuperAdmin(User $user, array $data): bool
    {
        if (! $user->role->isSuperAdmin()) {
            return false;
        }
        $losing = (isset($data['role_id']) && ! Role::find($data['role_id'])->isSuperAdmin()) || ($data['is_active'] ?? true) === false;
        if (! $losing) {
            return false;
        }
        $superRoleIds = Role::all()->filter->isSuperAdmin()->pluck('id');

        return User::whereIn('role_id', $superRoleIds)->where('is_active', true)->where('id', '!=', $user->id)->doesntExist();
    }
}
