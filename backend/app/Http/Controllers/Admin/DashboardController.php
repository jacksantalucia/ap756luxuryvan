<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Expense;
use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $money = $user->can('finance.view') || $user->can('orders.review');
        $tz = config('app.timezone');
        $now = now($tz);
        $monthStart = $now->copy()->startOfMonth();
        $prevStart = $monthStart->copy()->subMonthNoOverflow();
        $prevSameDay = $prevStart->copy()->addDays($now->day - 1)->endOfDay()->min($prevStart->copy()->endOfMonth()); // compare month-to-date

        $paid = fn ($from, $to) => (int) Payment::where('status', Payment::STATUS_PAID)->whereBetween('paid_at', [$from, $to])->sum('amount_satang') / 100;
        $active = Booking::whereIn('status', Booking::ACTIVE_STATUSES);

        $kpi = [
            'trips_today' => (clone $active)->whereBetween('pickup_at', [$now->copy()->startOfDay(), $now->copy()->endOfDay()])->count(),
            'trips_tomorrow' => (clone $active)->whereBetween('pickup_at', [$now->copy()->addDay()->startOfDay(), $now->copy()->addDay()->endOfDay()])->count(),
            'pending_review' => (clone $active)->where('price_status', 'estimated')->count(),
            'unassigned' => (clone $active)->whereNull('driver_id')->where('pickup_at', '>=', $now)->count(),
            'unpaid' => Booking::where('status', Booking::STATUS_PENDING_PAYMENT)->count(),
            'bookings_month' => Booking::where('created_at', '>=', $monthStart)->whereNotIn('status', [Booking::STATUS_EXPIRED])->count(),
            'bookings_prev' => Booking::whereBetween('created_at', [$prevStart, $prevSameDay])->whereNotIn('status', [Booking::STATUS_EXPIRED])->count(),
        ];
        if ($money) {
            $kpi += [
                'revenue_month' => $paid($monthStart, $now),
                'revenue_prev' => $paid($prevStart, $prevSameDay),
                'expenses_month' => (int) Expense::where('status', 'approved')->whereBetween('spent_on', [$monthStart->toDateString(), $now->toDateString()])->sum('amount'),
                'deposits_held' => (int) Booking::whereIn('status', [Booking::STATUS_DEPOSIT_PAID, Booking::STATUS_PAID, Booking::STATUS_CONFIRMED])->sum('paid_amount'),
                'outstanding' => (int) (clone $active)->where('paid_amount', '>', 0)->get()->sum(fn (Booking $b) => $b->outstandingAmount()),
            ];
        }

        // Last 30 days: bookings created and (if allowed) money received per day.
        $since = $now->copy()->subDays(29)->startOfDay();
        $bookingsByDay = Booking::where('created_at', '>=', $since)->whereNotIn('status', [Booking::STATUS_EXPIRED])
            ->selectRaw("to_char(created_at at time zone ?, 'YYYY-MM-DD') d, count(*) n", [$tz])->groupBy('d')->pluck('n', 'd');
        $revenueByDay = $money ? Payment::where('status', Payment::STATUS_PAID)->where('paid_at', '>=', $since)
            ->selectRaw("to_char(paid_at at time zone ?, 'YYYY-MM-DD') d, sum(amount_satang)/100 s", [$tz])->groupBy('d')->pluck('s', 'd') : collect();
        $series = [];
        for ($d = $since->copy(); $d->lte($now); $d->addDay()) {
            $k = $d->format('Y-m-d');
            $series[] = ['date' => $k, 'bookings' => (int) ($bookingsByDay[$k] ?? 0), 'revenue' => $money ? (int) ($revenueByDay[$k] ?? 0) : null];
        }

        $byVehicle = Booking::join('vehicles', 'vehicles.id', '=', 'bookings.vehicle_id')
            ->where('bookings.created_at', '>=', $monthStart)->whereNotIn('bookings.status', [Booking::STATUS_EXPIRED, Booking::STATUS_CANCELLED])
            ->groupBy('vehicles.id', 'vehicles.slug', 'vehicles.brand', 'vehicles.model')
            ->select('vehicles.slug', 'vehicles.brand', 'vehicles.model', DB::raw('count(*) n'), DB::raw('sum(coalesce(final_price, estimated_price)) v'))
            ->orderByDesc('n')->get()
            ->map(fn ($r) => ['slug' => $r->slug, 'vehicle' => "{$r->brand} {$r->model}", 'bookings' => (int) $r->n, 'value' => $money ? (int) $r->v : null]);

        $byStatus = Booking::where('created_at', '>=', $monthStart)->selectRaw('status, count(*) n')->groupBy('status')->pluck('n', 'status')
            ->map(fn ($n, $s) => ['status' => $s, 'label' => Booking::STATUS_LABELS[$s] ?? $s, 'count' => (int) $n])->values();

        $upcoming = Booking::with('vehicle:id,brand,model,slug', 'driver:id,name', 'customer:id,tier')->whereIn('status', Booking::ACTIVE_STATUSES)
            ->whereBetween('pickup_at', [$now->copy()->subHours(2), $now->copy()->addHours(48)])->orderBy('pickup_at')->limit(8)->get();

        $review = Booking::with('vehicle:id,brand,model,slug', 'customer:id,tier')->whereIn('status', Booking::ACTIVE_STATUSES)->where('price_status', 'estimated')
            ->orderBy('pickup_at')->limit(6)->get();

        // Service mix this month (airport / business / private).
        $byService = Booking::where('created_at', '>=', $monthStart)->whereNotIn('status', [Booking::STATUS_EXPIRED, Booking::STATUS_CANCELLED])
            ->selectRaw('service_type, count(*) n, sum(coalesce(final_price, estimated_price)) v')->groupBy('service_type')->orderByDesc('n')->get()
            ->map(fn ($r) => ['service' => $r->service_type, 'bookings' => (int) $r->n, 'value' => $money ? (int) $r->v : null]);

        // Last 6 months: money in vs approved expenses, and bookings.
        $monthly = [];
        for ($i = 5; $i >= 0; $i--) {
            $from = $monthStart->copy()->subMonthsNoOverflow($i);
            $to = $i === 0 ? $now->copy() : $from->copy()->endOfMonth();
            $monthly[] = [
                'month' => $from->format('Y-m'),
                'bookings' => Booking::whereBetween('created_at', [$from, $to])->whereNotIn('status', [Booking::STATUS_EXPIRED])->count(),
                'revenue' => $money ? $paid($from, $to) : null,
                'expenses' => $money ? (int) Expense::where('status', 'approved')->whereBetween('spent_on', [$from->toDateString(), $to->toDateString()])->sum('amount') : null,
            ];
        }

        // Pickups by hour of day over the last 90 days (when the fleet is busiest).
        $byHour = Booking::where('pickup_at', '>=', $now->copy()->subDays(90))->whereNotIn('status', [Booking::STATUS_EXPIRED, Booking::STATUS_CANCELLED])
            ->selectRaw('extract(hour from pickup_at at time zone ?)::int h, count(*) n', [$tz])->groupBy('h')->pluck('n', 'h');
        $hours = collect(range(0, 23))->map(fn ($h) => ['hour' => $h, 'bookings' => (int) ($byHour[$h] ?? 0)]);

        $seesOrders =$user->can('orders.view') || $user->can('dispatch.view');

        return response()->json([
            'show_money' => $money,
            'show_orders' => $seesOrders,
            'kpi' => $kpi,
            'series' => $series,
            'by_vehicle' => $byVehicle,
            'by_status' => $byStatus,
            'by_service' => $byService,
            'monthly' => $monthly,
            'by_hour' => $hours,
            'upcoming' => $seesOrders ? $upcoming->map->toAdminArray() : [],
            'review_queue' => $seesOrders ? $review->map->toAdminArray() : [],
        ]);
    }
}
