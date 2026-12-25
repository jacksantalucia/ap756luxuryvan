<?php

namespace App\Http\Controllers\Driver;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\Driver;
use App\Models\Expense;
use App\Models\Payment;
use App\Models\TripEvent;
use App\Models\TripMedia;
use App\Models\Vehicle;
use App\Models\WorkDay;
use App\Services\DriverCash;
use App\Services\DriverRules;
use App\Services\JobOffers;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Driver Portal API. Every query is scoped to the signed-in driver
 * ($request->attributes->get('driver')); other drivers' jobs return 404.
 */
class PortalController extends Controller
{
    private function driver(Request $request): Driver
    {
        return $request->attributes->get('driver');
    }

    private function tz(): string
    {
        return config('app.timezone');
    }

    /** A job of this driver (offered or accepted). */
    private function job(Request $request, string $code): Booking
    {
        app(JobOffers::class)->expireStale();

        return Booking::with(['vehicle', 'tripEvents', 'media'])->where('code', $code)->where('driver_id', $this->driver($request)->id)->firstOrFail();
    }

    private function today(Driver $driver): ?WorkDay
    {
        return WorkDay::with('vehicle')->where('driver_id', $driver->id)->where('work_date', now($this->tz())->toDateString())->first();
    }

    /** Customer contact is visible from the offer until 24h after the trip. */
    private function canSeeContact(Booking $b): bool
    {
        return in_array($b->driver_response, ['pending', 'accepted'], true) && now()->lte($b->endsAt()->addDay());
    }

    private function jobCard(Booking $b, bool $full = false): array
    {
        $tz = $this->tz();
        $data = [
            'code' => $b->code,
            'status' => $b->status,
            'driver_response' => $b->driver_response,
            'offer_expires_at' => $b->offer_expires_at?->toIso8601String(),
            'trip_status' => $b->trip_status,
            'service_type' => $b->service_type,
            'rental_type' => $b->rental_type,
            'pickup_address' => $b->pickup_address,
            'dropoff_address' => $b->dropoff_address,
            'pickup_at' => $b->pickup_at?->toIso8601String(),
            'pickup_time' => $b->pickup_at?->timezone($tz)->format('H:i'),
            'ends_at' => $b->endsAt()->toIso8601String(),
            'distance_km' => $b->distance_km,
            'duration_min' => (int) $b->pickup_at->diffInMinutes($b->endsAt(), true),
            'passengers' => $b->passengers,
            'customer_name' => $b->customer_name,
            'vehicle' => $b->vehicle?->name,
            'outstanding' => $b->outstandingAmount(), // to collect in cash unless the customer pays online
            'price_confirmed' => $b->price_status === 'confirmed',
            'uncollected_reason' => $b->uncollected_reason,
            'is_cancelled' => in_array($b->status, [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED], true),
        ];
        if ($full) {
            $contact = $this->canSeeContact($b);
            $cash = $b->payments()->where('driver_id', $b->driver_id)->where('method', 'cash')->where('status', Payment::STATUS_PAID)->latest('paid_at')->first();
            $data += [
                'pay_path' => $b->customerPath('payment'), // the customer pays on the driver's phone
                'cash_collected' => $cash ? ['amount' => $cash->amountBaht(), 'at' => $cash->paid_at?->toIso8601String()] : null,
                'phone' => $contact ? $b->phone : null,
                'note' => $b->note,
                'pickup_lat' => $b->pickup_lat, 'pickup_lng' => $b->pickup_lng, 'pickup_map_url' => $b->pickup_map_url,
                'dropoff_lat' => $b->dropoff_lat, 'dropoff_lng' => $b->dropoff_lng, 'dropoff_map_url' => $b->dropoff_map_url,
                'odometer_start' => $b->odometer_start,
                'odometer_end' => $b->odometer_end,
                'events' => $b->tripEvents->map(fn (TripEvent $e) => ['status' => $e->status, 'at' => $e->created_at?->toIso8601String(), 'odometer' => $e->odometer]),
                'media' => $b->media->map(fn (TripMedia $m) => $m->toArrayFor('/driver/api/media')),
            ];
        }

        return $data;
    }

    // ---------------- Home ----------------

    public function home(Request $request)
    {
        app(JobOffers::class)->expireStale();
        $d = $this->driver($request)->load('vehicle');
        $tz = $this->tz();
        $day = now($tz);

        $offers = Booking::with('vehicle')->where('driver_id', $d->id)->where('driver_response', 'pending')->whereIn('status', Booking::ACTIVE_STATUSES)->orderBy('pickup_at')->get();
        $today = Booking::with('vehicle')->where('driver_id', $d->id)->where('driver_response', 'accepted')
            ->where(fn ($q) => $q
                // Cancelled jobs stay on today's list, marked as cancelled, so they do not vanish without a word.
                ->where(fn ($x) => $x->whereBetween('pickup_at', [$day->copy()->startOfDay(), $day->copy()->endOfDay()])
                    ->whereIn('status', [...Booking::ACTIVE_STATUSES, Booking::STATUS_COMPLETED, Booking::STATUS_CANCELLED]))
                // Night and multi-day trips stay here until they are closed, also after midnight.
                ->orWhere(fn ($x) => $x->where('pickup_at', '<', $day->copy()->startOfDay())->whereIn('status', Booking::ACTIVE_STATUSES)
                    ->where(fn ($y) => $y->whereIn('trip_status', ['started', 'arrived', 'picked_up', 'dropped_off'])
                        ->orWhere(fn ($z) => $z->whereNull('trip_status')->where(fn ($e) => $e->where('return_at', '>', now())->orWhere('pickup_at', '>', now()->subHours(12)))))))
            ->orderBy('pickup_at')->get();
        $upcoming = Booking::with('vehicle')->where('driver_id', $d->id)->where('driver_response', 'accepted')
            ->whereIn('status', Booking::ACTIVE_STATUSES)
            ->whereBetween('pickup_at', [$day->copy()->addDay()->startOfDay(), $day->copy()->addDays(7)->endOfDay()])->orderBy('pickup_at')->limit(10)->get();
        $work = $this->today($d);

        return response()->json([
            'cash_held' => DriverCash::held($d->id)->get()->sum(fn ($p) => $p->amountBaht()),
            'driver' => ['name' => $d->name, 'nickname' => $d->nickname, 'is_available' => (bool) $d->is_available],
            'vehicle_today' => [
                'vehicle_id' => $work?->vehicle_id ?? $d->vehicle_id,
                'vehicle' => $work?->vehicle?->name ?? $d->vehicle?->name,
                'slug' => ($work?->vehicle ?? $d->vehicle)?->slug,
                // Same look as the vehicle card on the public site (3D model color/shape or real photo).
                'color' => ($work?->vehicle ?? $d->vehicle)?->color,
                'body_style' => ($work?->vehicle ?? $d->vehicle)?->body_style,
                'plate_no' => $work?->plate_no ?? $d->plate_no,
            ],
            'offers' => $offers->map(fn ($b) => $this->jobCard($b)),
            'today' => $today->map(fn ($b) => $this->jobCard($b)),
            'upcoming' => $upcoming->map(fn ($b) => $this->jobCard($b)),
            'vehicles' => Vehicle::where('is_active', true)->orderBy('sort')->get(['id', 'brand', 'model', 'slug'])->map(fn ($v) => ['id' => $v->id, 'name' => $v->name, 'slug' => $v->slug]),
        ]);
    }

    public function availability(Request $request)
    {
        $data = $request->validate(['is_available' => ['required', 'boolean']]);
        $d = $this->driver($request);
        $d->update($data);
        ActivityLog::record('driver.availability', $d, $data['is_available'] ? "{$d->name} พร้อมรับงาน" : "{$d->name} ปิดรับงาน");

        return response()->json(['is_available' => $d->is_available]);
    }

    public function vehicleToday(Request $request)
    {
        $data = $request->validate([
            'vehicle_id' => ['required', 'exists:vehicles,id'],
            'plate_no' => ['required', 'string', 'max:20'],
        ]);
        $d = $this->driver($request);
        WorkDay::updateOrCreate(['driver_id' => $d->id, 'work_date' => now($this->tz())->toDateString()], $data);
        ActivityLog::record('driver.vehicle_today', $d, "{$d->name} ใช้รถ {$data['plate_no']} วันนี้");

        return $this->home($request);
    }

    // ---------------- Jobs ----------------

    public function show(Request $request, string $code)
    {
        return response()->json($this->jobCard($this->job($request, $code), true));
    }

    public function respond(Request $request, string $code, JobOffers $offers)
    {
        $data = $request->validate(['accept' => ['required', 'boolean']]);
        $b = $offers->respond($this->job($request, $code), $this->driver($request), $data['accept']);

        return response()->json(['ok' => true, 'driver_response' => $b->driver_response]);
    }

    /** Next trip step, in order: started → arrived → picked_up → dropped_off → closed. */
    public function step(Request $request, string $code)
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(TripEvent::STEPS)],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'odometer' => ['nullable', 'integer', 'between:0,9999999'],
            'note' => ['nullable', 'string', 'max:255'],
            'uncollected_reason' => ['nullable', 'string', 'max:200'],
        ]);
        $b = $this->job($request, $code);
        $d = $this->driver($request);

        abort_if($b->driver_response !== 'accepted', 422, 'กรุณากดรับงานก่อน');
        abort_if(in_array($b->status, [Booking::STATUS_CANCELLED, Booking::STATUS_EXPIRED], true), 422, 'งานนี้ถูกยกเลิกแล้ว');
        abort_if($b->trip_status === 'closed' || $b->status === Booking::STATUS_COMPLETED, 422, 'ปิดงานนี้ไปแล้ว');
        $expected = TripEvent::STEPS[$b->trip_status ? array_search($b->trip_status, TripEvent::STEPS, true) + 1 : 0];
        abort_if($data['status'] !== $expected, 422, 'กรุณาทำตามลำดับ: ขั้นถัดไปคือ “'.TripEvent::LABELS[$expected].'”');
        abort_if($expected === 'started' && $b->pickup_at->gt(now()->addHours(12)), 422, 'ยังไม่ถึงเวลาเริ่มงานนี้');
        // Each step needs its photos first (see TripMedia::STEP_PHOTOS).
        $missing = TripMedia::missingFor($b, $expected);
        abort_if($missing, 422, 'กรุณาถ่ายรูปก่อน: '.implode(', ', $missing));
        // No trip is closed with a balance by accident: collect it, let the customer pay online, or say why not.
        $uncollected = $expected === 'closed' && $b->outstandingAmount() > 0 ? trim((string) ($data['uncollected_reason'] ?? '')) : null;
        abort_if($uncollected === '', 422, 'ลูกค้ายังค้างชำระ '.number_format($b->outstandingAmount()).' บาท กรุณารับเงินหรือระบุเหตุผลก่อนปิดงาน');
        // The odometer is no longer asked for; a reading that is sent is still checked.
        if (isset($data['odometer']) && $b->odometer_start && in_array($expected, ['dropped_off', 'closed'], true) && $data['odometer'] < $b->odometer_start) {
            abort(422, 'เลขไมล์น้อยกว่าตอนรับผู้โดยสาร');
        }

        DB::transaction(function () use ($b, $d, $data, $expected, $uncollected) {
            // Two taps at the same moment: only the first one counts.
            $now = Booking::whereKey($b->id)->lockForUpdate()->firstOrFail(['id', 'driver_id', 'trip_status', 'status']);
            abort_if($now->trip_status !== $b->trip_status || $now->driver_id !== $d->id || $now->status === Booking::STATUS_CANCELLED, 422, 'สถานะงานเปลี่ยนไปแล้ว กรุณารีเฟรชหน้านี้');
            TripEvent::create(['booking_id' => $b->id, 'driver_id' => $d->id, 'status' => $expected] + array_intersect_key($data, array_flip(['lat', 'lng', 'odometer', 'note'])));
            $update = ['trip_status' => $expected] + ($uncollected ? ['uncollected_reason' => $uncollected] : []);
            if ($expected === 'picked_up' && isset($data['odometer'])) {
                $update['odometer_start'] = $data['odometer'];
            }
            if (in_array($expected, ['dropped_off', 'closed'], true) && isset($data['odometer'])) {
                $update['odometer_end'] = $data['odometer'];
            }
            // Closing the trip completes the booking (same rule as the back office).
            if ($expected === 'closed' && in_array($b->status, Booking::ACTIVE_STATUSES, true)) {
                $update['status'] = Booking::STATUS_COMPLETED;
            }
            $b->update($update);
            // Work time follows the trip: from the customer's pick-up time to closing the job.
            DriverRules::syncTrip($b, $expected);
        });
        ActivityLog::record('driver.trip_'.$expected, $b, "{$d->name}: ".TripEvent::LABELS[$expected].($uncollected ? ' · เก็บเงินไม่ได้ '.number_format($b->outstandingAmount())." บาท: $uncollected" : ''));

        return $this->show($request, $code);
    }

    public function upload(Request $request, string $code)
    {
        $data = $request->validate([
            'kind' => ['required', Rule::in(TripMedia::KINDS)],
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'taken_at' => ['nullable', 'date'],
        ]);
        $b = $this->job($request, $code);
        abort_if($b->driver_response !== 'accepted', 422, 'กรุณากดรับงานก่อน');
        abort_if(! $b->trip_status, 422, 'กรุณากดเริ่มงานก่อน');
        abort_if($b->trip_status === 'closed' || $b->status === Booking::STATUS_COMPLETED, 422, 'ปิดงานนี้ไปแล้ว');
        // Photos belong to the step the driver is about to confirm.
        $next = TripEvent::STEPS[array_search($b->trip_status, TripEvent::STEPS, true) + 1];
        abort_if(TripMedia::stepOf($data['kind']) !== $next, 422, 'รูปนี้ไม่ใช่ของขั้นตอนปัจจุบัน');
        abort_unless(@getimagesize($data['file']->getRealPath()), 422, 'ไฟล์ไม่ใช่รูปภาพ');

        // One photo per kind: a retake replaces the old one.
        $b->media()->where('kind', $data['kind'])->get()->each(function (TripMedia $m) {
            Storage::disk('local')->delete($m->path);
            $m->delete();
        });
        $path = $data['file']->storeAs("trips/{$b->id}", Str::uuid().'.'.$data['file']->extension(), 'local');
        $m = $b->media()->create([
            'driver_id' => $this->driver($request)->id,
            'kind' => $data['kind'],
            'path' => $path,
            'mime' => $data['file']->getMimeType(),
            'size' => $data['file']->getSize(),
            'lat' => $data['lat'] ?? null,
            'lng' => $data['lng'] ?? null,
            'taken_at' => isset($data['taken_at']) ? Carbon::parse($data['taken_at'])->timezone(config('app.timezone')) : now(), // phones send UTC
        ]);

        return response()->json($m->toArrayFor('/driver/api/media'), 201);
    }

    public function media(Request $request, TripMedia $media)
    {
        abort_unless($media->booking()->where('driver_id', $this->driver($request)->id)->exists(), 404);

        return response()->file(Storage::disk('local')->path($media->path), ['Content-Type' => $media->mime, 'Cache-Control' => 'private, max-age=3600']);
    }

    public function deleteMedia(Request $request, TripMedia $media)
    {
        $b = $media->booking;
        abort_unless($b && $b->driver_id === $this->driver($request)->id && $b->trip_status && $b->trip_status !== 'closed', 404);
        $next = TripEvent::STEPS[array_search($b->trip_status, TripEvent::STEPS, true) + 1];
        abort_if(TripMedia::stepOf($media->kind) !== $next, 422, 'ขั้นตอนนี้ยืนยันไปแล้ว ลบรูปไม่ได้');
        Storage::disk('local')->delete($media->path);
        $media->delete();

        return response()->json(['ok' => true]);
    }

    // ---------------- Expenses ----------------

    public function expenses(Request $request)
    {
        $d = $this->driver($request);
        $tz = $this->tz();
        $request->validate(['date' => ['nullable', 'date']]);
        $date = $request->query('date') ? Carbon::parse($request->query('date'), $tz) : now($tz);
        $list = Expense::with('booking:id,code')->where('driver_id', $d->id)->where('from_driver', true)->whereDate('spent_on', $date->toDateString())->latest('id')->get();
        $jobs = Booking::where('driver_id', $d->id)->where('driver_response', 'accepted')
            ->whereBetween('pickup_at', [$date->copy()->subDay()->startOfDay(), $date->copy()->endOfDay()])->orderBy('pickup_at')->get();

        return response()->json([
            'date' => $date->toDateString(),
            'total' => (int) $list->where('status', '!=', 'rejected')->sum('amount'),
            'count' => $list->count(),
            'pending' => $list->where('status', 'pending')->count(),
            'items' => $list->map(fn (Expense $e) => [
                'id' => $e->id, 'category' => $e->category, 'label' => Expense::CATEGORIES[$e->category] ?? $e->category,
                'description' => $e->description, 'amount' => $e->amount, 'liters' => $e->liters !== null ? (float) $e->liters : null,
                'booking_code' => $e->booking?->code, 'status' => $e->status, 'reject_reason' => $e->reject_reason,
                'has_receipt' => (bool) $e->receipt_path, 'time' => $e->created_at?->timezone($tz)->format('H:i'),
            ]),
            'jobs' => $jobs->map(fn ($b) => ['code' => $b->code, 'label' => "{$b->code} · {$b->pickup_address} → {$b->dropoff_address}"]),
        ]);
    }

    public function storeExpense(Request $request)
    {
        $d = $this->driver($request);
        $data = $request->validate([
            'category' => ['required', Rule::in(['fuel', 'toll', 'parking', 'other'])],
            'amount' => ['required', 'integer', 'min:1', 'max:100000'],
            'liters' => ['nullable', 'required_if:category,fuel', 'numeric', 'min:0.1', 'max:500'],
            'odometer' => ['nullable', 'integer', 'between:0,9999999'],
            'booking_code' => ['nullable', 'string'],
            'description' => ['nullable', 'string', 'max:120'],
            'receipt' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
        ]);
        $bookingId = null;
        if (! empty($data['booking_code'])) {
            $bookingId = Booking::where('code', $data['booking_code'])->where('driver_id', $d->id)->value('id');
            abort_unless($bookingId, 422, 'ไม่พบงานนี้ในรายการของคุณ');
        }
        if (isset($data['receipt'])) {
            abort_unless(@getimagesize($data['receipt']->getRealPath()), 422, 'ไฟล์ใบเสร็จไม่ใช่รูปภาพ');
        }
        $work = $this->today($d);
        $label = ['fuel' => 'เติมน้ำมัน', 'toll' => 'ค่าทางด่วน', 'parking' => 'ค่าจอดรถ', 'other' => 'ค่าใช้จ่ายอื่น'][$data['category']];
        $description = trim($data['description'] ?? '') ?: $label.($data['category'] === 'fuel' ? ' '.rtrim(rtrim(number_format((float) $data['liters'], 2), '0'), '.').' ลิตร' : '');

        $expense = Expense::create([
            'spent_on' => now($this->tz())->toDateString(),
            'category' => $data['category'],
            'status' => 'pending',
            'from_driver' => true,
            'description' => $description,
            'amount' => $data['amount'],
            'vat_amount' => 0,
            'withholding_tax' => 0,
            'liters' => $data['liters'] ?? null,
            'odometer' => $data['odometer'] ?? null,
            'booking_id' => $bookingId,
            'driver_id' => $d->id,
            'vehicle_id' => $work?->vehicle_id ?? $d->vehicle_id,
            'receipt_path' => isset($data['receipt']) ? $data['receipt']->storeAs('receipts/'.now()->format('Y/m'), Str::uuid().'.'.$data['receipt']->extension(), 'local') : null,
        ]);
        ActivityLog::record('driver.expense_submitted', $expense, "{$d->name} ส่งค่าใช้จ่าย {$description} ".number_format($expense->amount).' บาท');

        return $this->expenses($request);
    }

    // ---------------- Time / OT ----------------

    public function time(Request $request)
    {
        $d = $this->driver($request);
        $tz = $this->tz();
        $now = now($tz);
        $rules = DriverRules::get();
        DriverRules::rollOver($d->id);
        $today = $this->today($d);
        $isOpen = fn (?WorkDay $w) => $w && $w->clock_in && ! $w->clock_out;
        $todayCard = $isOpen($today) ? ['clock_out' => null, 'status' => 'open'] + DriverRules::preview($today)->toPortalArray() : $today?->toPortalArray();

        $weekStart = $now->copy()->startOfWeek(Carbon::MONDAY);
        $rows = WorkDay::where('driver_id', $d->id)->whereBetween('work_date', [$weekStart->toDateString(), $weekStart->copy()->addDays(6)->toDateString()])->get()->keyBy(fn ($w) => $w->work_date->toDateString());
        $cap = (int) round($rules['regular_hours'] * 60);
        $week = [];
        foreach (range(0, 6) as $i) {
            $date = $weekStart->copy()->addDays($i)->toDateString();
            $w = $rows[$date] ?? null;
            $worked = ($isOpen($w) ? DriverRules::preview($w) : $w)?->workedMinutes() ?? 0;
            $week[] = ['date' => $date, 'regular' => min($worked, $cap), 'ot' => max(0, $worked - $cap), 'is_today' => $date === $now->toDateString()];
        }

        return response()->json([
            'today' => $todayCard,
            'rules' => $rules,
            'week' => $week,
            'week_total' => array_sum(array_map(fn ($x) => $x['regular'] + $x['ot'], $week)),
            'week_ot' => array_sum(array_column($week, 'ot')),
        ]);
    }
}
