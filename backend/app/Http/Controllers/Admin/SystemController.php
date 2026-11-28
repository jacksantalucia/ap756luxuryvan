<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\AdminToken;
use App\Models\Booking;
use App\Models\User;
use App\Services\BeamPayment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** IT dashboard: health, usage and the audit trail. */
class SystemController extends Controller
{
    public function overview(BeamPayment $beam)
    {
        $dbOk = true;
        $dbVersion = null;
        $dbSize = null;
        try {
            $dbVersion = DB::selectOne('select version() as v')->v;
            $dbSize = (int) DB::selectOne('select pg_database_size(current_database()) as s')->s;
        } catch (\Throwable) {
            $dbOk = false;
        }
        $disk = @disk_free_space(base_path());

        $since = now()->subDay();

        return response()->json([
            'checks' => [
                ['key' => 'api', 'label' => 'API', 'ok' => true, 'detail' => 'Laravel '.app()->version().' · PHP '.PHP_VERSION],
                ['key' => 'db', 'label' => 'ฐานข้อมูล PostgreSQL', 'ok' => $dbOk, 'detail' => $dbVersion ? strtok($dbVersion, ',') : 'เชื่อมต่อไม่ได้'],
                ['key' => 'payment', 'label' => 'Beam Payment', 'ok' => ! $beam->isMock(), 'warn' => $beam->isMock(), 'detail' => $beam->isMock() ? 'โหมดทดสอบ (ยังไม่ได้ใส่คีย์ Beam)' : 'เชื่อมต่อจริง'],
                ['key' => 'webhook', 'label' => 'Webhook Secret', 'ok' => filled(config('services.beam.webhook_secret')), 'warn' => blank(config('services.beam.webhook_secret')), 'detail' => filled(config('services.beam.webhook_secret')) ? 'ตั้งค่าแล้ว' : 'ยังไม่ได้ตั้งค่า'],
                ['key' => 'debug', 'label' => 'โหมด Debug', 'ok' => ! config('app.debug'), 'warn' => (bool) config('app.debug'), 'detail' => config('app.debug') ? 'เปิดอยู่ (ควรปิดบน production)' : 'ปิด'],
            ],
            'stats' => [
                'users' => User::count(),
                'active_users' => User::where('is_active', true)->count(),
                'sessions' => AdminToken::where('expires_at', '>', now())->count(),
                'logins_24h' => ActivityLog::where('action', 'auth.login')->where('created_at', '>=', $since)->count(),
                'failed_logins_24h' => ActivityLog::where('action', 'auth.login_failed')->where('created_at', '>=', $since)->count(),
                'bookings' => Booking::count(),
                'db_size_mb' => $dbSize ? round($dbSize / 1048576, 1) : null,
                'disk_free_gb' => $disk ? round($disk / 1073741824, 1) : null,
            ],
            'env' => app()->environment(),
            'timezone' => config('app.timezone'),
            'recent_failed_logins' => ActivityLog::where('action', 'auth.login_failed')->latest('created_at')->limit(8)->get()
                ->map(fn ($l) => ['email' => $l->description, 'ip' => $l->ip, 'at' => $l->created_at?->toIso8601String()]),
        ]);
    }

    public function audit(Request $request)
    {
        $q = ActivityLog::with('user:id,name')->latest('created_at');
        if ($a = $request->query('action')) {
            $q->where('action', 'like', "$a%");
        }
        if ($u = $request->query('user_id')) {
            $q->where('user_id', $u);
        }
        if ($s = $request->query('q')) {
            $q->where(fn ($w) => $w->where('description', 'ilike', "%$s%")->orWhere('ip', 'like', "%$s%"));
        }
        $page = $q->paginate(30);

        return response()->json([
            'data' => collect($page->items())->map(fn (ActivityLog $l) => [
                'id' => $l->id,
                'at' => $l->created_at?->toIso8601String(),
                'user' => $l->user?->name,
                'action' => $l->action,
                'subject' => $l->subject_type ? "{$l->subject_type} #{$l->subject_id}" : null,
                'description' => $l->description,
                'meta' => $l->meta,
                'ip' => $l->ip,
            ]),
            'meta' => ['page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }
}
