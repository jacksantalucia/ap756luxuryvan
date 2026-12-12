<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\Driver;
use App\Services\DispatchService;
use App\Services\JobOffers;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class DispatchController extends Controller
{
    /** Trips between from..to for the queue calendar, plus the drivers (rows). */
    public function calendar(Request $request)
    {
        $data = $request->validate(['from' => ['required', 'date'], 'to' => ['required', 'date', 'after_or_equal:from']]);
        $tz = config('app.timezone');
        $from = Carbon::parse($data['from'], $tz)->startOfDay();
        $to = Carbon::parse($data['to'], $tz)->endOfDay();
        abort_if($from->diffInDays($to) > 62, 422, 'ช่วงวันที่ยาวเกินไป');
        app(JobOffers::class)->expireStale();

        $trips = Booking::with(['vehicle:id,brand,model,slug', 'driver:id,name', 'customer:id,tier'])
            ->whereIn('status', [...Booking::ACTIVE_STATUSES, Booking::STATUS_COMPLETED])
            ->whereBetween('pickup_at', [$from, $to])
            ->orderBy('pickup_at')
            ->get();

        return response()->json([
            'trips' => $trips->map->toAdminArray(),
            'drivers' => Driver::with('vehicle:id,brand,model')->where('status', '!=', 'inactive')->orderBy('name')->get()->map->toAdminArray(),
            'summary' => [
                'trips' => $trips->count(),
                'unassigned' => $trips->whereNull('driver_id')->whereIn('status', Booking::ACTIVE_STATUSES)->count(),
                'drivers_active' => Driver::where('status', 'active')->count(),
            ],
        ]);
    }

    public function suggest(Booking $booking, DispatchService $dispatch)
    {
        return response()->json(['order' => $booking->load('vehicle', 'driver')->toAdminArray(), 'suggestions' => $dispatch->suggest($booking)]);
    }

    public function assign(Request $request, Booking $booking, DispatchService $dispatch)
    {
        $data = $request->validate([
            'driver_id' => ['nullable', 'exists:drivers,id'],
            'force' => ['boolean'],
        ]);
        if (! in_array($booking->status, Booking::ACTIVE_STATUSES, true)) {
            return response()->json(['message' => 'งานนี้ปิดไปแล้ว มอบหมายไม่ได้'], 422);
        }

        $driver = isset($data['driver_id']) ? Driver::find($data['driver_id']) : null;
        if ($driver) {
            if ($driver->status === 'inactive') {
                return response()->json(['message' => 'คนขับคนนี้ไม่ได้ทำงานแล้ว'], 422);
            }
            $conflicts = $dispatch->conflicts($driver->id, $booking);
            $problems = $dispatch->personalBlockers($driver, $booking);
            if ($conflicts->isNotEmpty()) {
                $problems[] = 'มีงานทับซ้อน: '.$conflicts->pluck('code')->implode(', ');
            }
            if ($problems && ! ($data['force'] ?? false)) {
                return response()->json([
                    'message' => "{$driver->name} ".implode(' · ', $problems),
                    'code' => 'conflict',
                    'conflicts' => $conflicts->map->toAdminArray(),
                ], 409);
            }
        }

        $old = $booking->driver?->name;
        // Drivers with a portal account must accept the job; others are accepted immediately.
        app(JobOffers::class)->offer($booking, $driver);
        ActivityLog::record('dispatch.assigned', $booking, $driver ? "มอบหมาย {$driver->name}".($old ? " (แทน {$old})" : '').(($data['force'] ?? false) ? ' [ยืนยันแม้คนขับไม่ว่าง]' : '') : "ยกเลิกการมอบหมาย {$old}");

        return response()->json(['order' => $booking->fresh(['vehicle', 'driver', 'customer'])->toAdminArray()]);
    }
}
