<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\Customer;
use App\Services\Omnichannel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CustomerController extends Controller
{
    private function statsQuery()
    {
        $done = "status not in ('cancelled','expired')";

        return Customer::query()
            ->addSelect(['customers.*'])
            ->selectSub(Booking::selectRaw('count(*)')->whereColumn('customer_id', 'customers.id'), 'bookings_count')
            ->selectSub(Booking::selectRaw("coalesce(sum(case when $done then coalesce(final_price, estimated_price) else 0 end),0)")->whereColumn('customer_id', 'customers.id'), 'total_value')
            ->selectSub(Booking::selectRaw('coalesce(sum(paid_amount),0)')->whereColumn('customer_id', 'customers.id'), 'total_paid')
            ->selectSub(Booking::selectRaw('max(pickup_at)')->whereColumn('customer_id', 'customers.id'), 'last_trip_at');
    }

    private function row(Customer $c): array
    {
        return [
            'id' => $c->id,
            'name' => $c->name,
            'phone' => $c->phone,
            'email' => $c->email,
            'line_id' => $c->line_id,
            'company' => $c->company,
            'tax_id' => $c->tax_id,
            'address' => $c->address,
            'tier' => $c->tier,
            'tags' => $c->tags ?? [],
            'notes' => $c->notes,
            'bookings_count' => (int) ($c->bookings_count ?? 0),
            'total_value' => (int) ($c->total_value ?? 0),
            'total_paid' => (int) ($c->total_paid ?? 0),
            'last_trip_at' => $c->last_trip_at ? \Illuminate\Support\Carbon::parse($c->last_trip_at)->toIso8601String() : null,
            'created_at' => $c->created_at?->toIso8601String(),
        ];
    }

    public function index(Request $request)
    {
        $q = $this->statsQuery();
        if ($s = trim((string) $request->query('q'))) {
            $digits = preg_match('/^[\d\s+()-]+$/', $s) ? preg_replace('/\D/', '', $s) : ''; // only when it looks like a phone number
            $q->where(fn ($w) => $w->where('name', 'ilike', "%$s%")->orWhere('company', 'ilike', "%$s%")->orWhere('email', 'ilike', "%$s%")
                ->when($digits !== '', fn ($w) => $w->orWhere('phone', 'like', "%$digits%")));
        }
        if ($t = $request->query('tier')) {
            $q->where('tier', $t);
        }
        match ($request->query('sort')) {
            'value' => $q->orderByDesc('total_value'),
            'recent' => $q->orderByRaw('last_trip_at desc nulls last'),
            default => $q->orderByDesc('customers.created_at'),
        };
        $page = $q->paginate(20);

        return response()->json([
            'data' => collect($page->items())->map(fn ($c) => $this->row($c)),
            'meta' => ['page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
            'summary' => [
                'total' => Customer::count(),
                'vip' => Customer::where('tier', 'vip')->count(),
                'corporate' => Customer::where('tier', 'corporate')->count(),
                'new_30d' => Customer::where('created_at', '>=', now()->subDays(30))->count(),
            ],
        ]);
    }

    public function show(int|string $id)
    {
        $c = $this->statsQuery()->findOrFail($id);
        $bookings = Booking::with('vehicle:id,brand,model,slug', 'driver:id,name')->where('customer_id', $id)->latest('pickup_at')->limit(100)->get();

        return response()->json(['customer' => $this->row($c), 'bookings' => $bookings->map->toAdminArray()]);
    }

    private function rules(?Customer $c = null): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['required', 'string', 'regex:/^(0\d{8,9}|\+\d{8,15})$/', Rule::unique('customers', 'phone')->ignore($c?->id)],
            'email' => ['nullable', 'email', 'max:160'],
            'line_id' => ['nullable', 'string', 'max:64'],
            'company' => ['nullable', 'string', 'max:160'],
            'tax_id' => ['nullable', 'digits:13'],
            'address' => ['nullable', 'string', 'max:500'],
            'tier' => ['required', Rule::in(Customer::TIERS)],
            'tags' => ['array', 'max:10'],
            'tags.*' => ['string', 'max:30'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /** "+66 85 111 2222" is stored as 0851112222, as on the website, so one person stays one customer. */
    private function plainPhone(Request $request): void
    {
        $phone = $request->input('phone');
        $request->merge(['phone' => is_string($phone) ? Omnichannel::digits($phone) : null]);
    }

    public function store(Request $request)
    {
        $this->plainPhone($request);
        $c = Customer::create($request->validate($this->rules()));
        ActivityLog::record('customer.created', $c, "เพิ่มลูกค้า {$c->name}");

        return $this->show($c->id)->setStatusCode(201);
    }

    public function update(Request $request, Customer $customer)
    {
        $this->plainPhone($request);
        $data = $request->validate($this->rules($customer));
        DB::transaction(function () use ($customer, $data) {
            $customer->update($data);
            // Keep the name/phone on this customer's bookings in step.
            Booking::where('customer_id', $customer->id)->update(['customer_name' => $customer->name, 'phone' => $customer->phone]);
        });
        ActivityLog::record('customer.updated', $customer, "แก้ไขลูกค้า {$customer->name}");

        return $this->show($customer->id);
    }

    public function destroy(Customer $customer)
    {
        if ($customer->bookings()->exists()) {
            return response()->json(['message' => 'ลบไม่ได้: ลูกค้ามีประวัติการจอง'], 422);
        }
        $customer->delete();
        ActivityLog::record('customer.deleted', null, "ลบลูกค้า {$customer->name}");

        return response()->json(['ok' => true]);
    }
}
