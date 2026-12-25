<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\CmsItem;
use App\Models\Setting;
use App\Models\Driver;
use App\Models\Vehicle;
use App\Services\SeatLayout;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class CmsController extends Controller
{
    // ---------- Vehicles (fleet content & prices) ----------

    public function vehicles()
    {
        return response()->json(Vehicle::withCount('bookings')->orderBy('sort')->get()->map(fn (Vehicle $v) => $v->only([
            'id', 'slug', 'brand', 'model', 'tagline', 'description', 'seats', 'luggage', 'color', 'body_style', 'badge', 'base_fare', 'included_km',
            'price_per_km', 'hourly_rate', 'min_hours', 'daily_rate', 'amenities', 'rating', 'is_active', 'sort', 'bookings_count',
        ]) + ['translations' => $v->translations()]));
    }

    /** $req = 'required' when creating, 'sometimes' when updating. */
    private function vehicleRules(string $req): array
    {
        return [
            'brand' => [$req, 'string', 'max:60'],
            'model' => [$req, 'string', 'max:60'],
            'tagline' => ['nullable', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:2000'],
            'seats' => ['sometimes', 'integer', 'between:'.SeatLayout::MIN.','.SeatLayout::MAX],
            'luggage' => [$req, 'integer', 'between:0,30'],
            'color' => [$req, 'regex:/^#[0-9a-fA-F]{6}$/'],
            'body_style' => [$req, Rule::in(['van', 'mpv', 'sedan'])],
            'badge' => ['nullable', 'string', 'max:30'],
            'base_fare' => [$req, 'integer', 'between:0,1000000'],
            'included_km' => [$req, 'integer', 'between:0,1000'],
            'price_per_km' => [$req, 'integer', 'between:0,10000'],
            'hourly_rate' => [$req, 'integer', 'between:0,100000'],
            'min_hours' => [$req, 'integer', 'between:1,24'],
            'daily_rate' => [$req, 'integer', 'between:0,1000000'],
            'amenities' => ['sometimes', 'array', 'max:30'],
            'amenities.*' => ['string', 'max:60'],
            'rating' => ['sometimes', 'numeric', 'between:1,5'],
            'is_active' => ['sometimes', 'boolean'],
            'sort' => ['sometimes', 'integer', 'between:0,999'],
            ...Vehicle::translationRules('translations', [
                'tagline' => ['string', 'max:200'], 'description' => ['string', 'max:3000'], 'badge' => ['string', 'max:40'],
                'amenities' => ['array', 'max:30'], 'amenities.*' => ['string', 'max:80'],
            ]),
            // "auto" = build from `seats`, or the slug of a vehicle whose seat layout to copy.
            'layout_source' => ['sometimes', 'string', Rule::in(['auto', ...Vehicle::pluck('slug')->all()])],
        ];
    }

    /** Applies layout_source → seat_layout; `seats` always follows the layout. */
    private function withLayout(array $data, ?Vehicle $vehicle = null): array
    {
        if (array_key_exists('translations', $data)) {
            $data['translations'] = Vehicle::filledTranslations($data['translations']);
        }
        $source = $data['layout_source'] ?? null;
        unset($data['layout_source']);
        if ($source === 'auto') {
            $data['seat_layout'] = SeatLayout::generate((int) ($data['seats'] ?? $vehicle?->seats ?? 6));
        } elseif ($source) {
            $data['seat_layout'] = Vehicle::where('slug', $source)->value('seat_layout');
        }
        if (isset($data['seat_layout'])) {
            $data['seats'] = SeatLayout::count($data['seat_layout']);
        } else {
            unset($data['seats']); // seat count can only change together with the layout
        }

        return $data;
    }

    public function storeVehicle(Request $request)
    {
        $data = $this->withLayout($request->validate($this->vehicleRules('required') + ['layout_source' => ['required', 'string', Rule::in(['auto', ...Vehicle::pluck('slug')->all()])]]));

        $base = Str::slug($data['brand'].' '.$data['model']) ?: 'vehicle-'.Str::lower(Str::random(6));
        $slug = $base;
        for ($i = 2; Vehicle::where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        $vehicle = Vehicle::create($data + [
            'slug' => $slug,
            'amenities' => [],
            'rating' => 5.0,
            'is_active' => true,
            'sort' => (int) Vehicle::max('sort') + 1,
        ]);
        ActivityLog::record('cms.vehicle_created', $vehicle, "เพิ่มรถ {$vehicle->name}");

        return response()->json(['id' => $vehicle->id, 'slug' => $vehicle->slug, 'seats' => $vehicle->seats], 201);
    }

    public function updateVehicle(Request $request, Vehicle $vehicle)
    {
        $data = $this->withLayout($request->validate($this->vehicleRules('sometimes')), $vehicle);
        $priceKeys = ['base_fare', 'included_km', 'price_per_km', 'hourly_rate', 'min_hours', 'daily_rate'];
        $before = $vehicle->only(array_intersect(array_keys($data), $priceKeys));
        $vehicle->update($data);
        ActivityLog::record('cms.vehicle_updated', $vehicle, "แก้ไขข้อมูลรถ {$vehicle->name}", $before ? ['price_before' => $before, 'price_after' => $vehicle->only(array_keys($before))] : []);

        return response()->json(['ok' => true]);
    }

    public function destroyVehicle(Vehicle $vehicle)
    {
        if ($vehicle->bookings()->exists()) {
            return response()->json(['message' => 'ลบไม่ได้ เพราะรถรุ่นนี้มีประวัติการจองแล้ว ใช้ “ซ่อน” แทนเพื่อไม่ให้แสดงบนเว็บ'], 422);
        }
        DB::transaction(function () use ($vehicle) {
            Driver::where('vehicle_id', $vehicle->id)->update(['vehicle_id' => null]);
            $vehicle->delete();
        });
        ActivityLog::record('cms.vehicle_deleted', null, "ลบรถ {$vehicle->name}", ['slug' => $vehicle->slug]);

        return response()->json(['ok' => true]);
    }

    // ---------- Site settings ----------

    public function settings()
    {
        return response()->json(collect(array_keys(Setting::DEFAULTS))->mapWithKeys(fn ($k) => [$k => Setting::get($k)]));
    }

    public function updateSettings(Request $request)
    {
        $data = $request->validate([
            'contact' => ['sometimes', 'array'],
            'contact.phones' => ['array', 'min:1', 'max:5'],
            'contact.phones.*.label' => ['required', 'string', 'max:20'],
            'contact.phones.*.tel' => ['required', 'regex:/^\+?\d{9,15}$/'],
            'contact.facebook' => ['nullable', 'url', 'max:255'],
            'contact.line_id' => ['nullable', 'string', 'max:64'],
            'contact.line_url' => ['nullable', 'url', 'max:255'],
            'contact.whatsapp' => ['nullable', 'url', 'max:255'],
            'contact.wechat_id' => ['nullable', 'string', 'max:64'],
            'contact.email' => ['nullable', 'email', 'max:160'],
            'contact.address' => ['nullable', 'string', 'max:500'],
            'hero' => ['sometimes', 'array'],
            'hero.eyebrow' => ['nullable', 'string', 'max:60'],
            'hero.title' => ['nullable', 'string', 'max:120'],
            'hero.subtitle' => ['nullable', 'string', 'max:300'],
            ...CmsItem::translationRules('hero.translations', ['eyebrow' => ['string', 'max:80'], 'title' => ['string', 'max:160'], 'subtitle' => ['string', 'max:400']]),
            'thai_journey' => ['sometimes', 'array'],
            'thai_journey.enabled' => ['required_with:thai_journey', 'boolean'],
            'thai_journey.scenes' => ['required_with:thai_journey', 'array', 'min:1', 'max:'.count(Setting::DEFAULTS['thai_journey']['scenes'])],
            'thai_journey.scenes.*.key' => ['required', 'distinct', Rule::in(array_column(Setting::DEFAULTS['thai_journey']['scenes'], 'key'))],
            'thai_journey.scenes.*.enabled' => ['required', 'boolean'],
            'thai_journey.scenes.*.city' => ['required', 'string', 'max:30'],
            'thai_journey.scenes.*.km' => ['nullable', 'string', 'max:20'],
            'thai_journey.scenes.*.eyebrow' => ['nullable', 'string', 'max:40'],
            'thai_journey.scenes.*.title' => ['required', 'string', 'max:80'],
            'thai_journey.scenes.*.desc' => ['nullable', 'string', 'max:300'],
            'thai_journey.scenes.*.perks' => ['array', 'max:4'],
            'thai_journey.scenes.*.perks.*' => ['string', 'max:40'],
            ...CmsItem::translationRules('thai_journey.scenes.*.translations', [
                'city' => ['string', 'max:40'], 'km' => ['string', 'max:30'], 'eyebrow' => ['string', 'max:60'], 'title' => ['string', 'max:120'],
                'desc' => ['string', 'max:400'], 'perks' => ['array', 'max:4'], 'perks.*' => ['string', 'max:60'],
            ]),
            'company' => ['sometimes', 'array'],
            'company.legal_name' => ['nullable', 'string', 'max:200'],
            'company.tax_id' => ['nullable', 'digits:13'],
            'company.address' => ['nullable', 'string', 'max:500'],
            'company.vat_registered' => ['boolean'],
            'company.vat_rate' => ['numeric', 'between:0,20'],
        ]);
        if (isset($data['hero']['translations'])) {
            $data['hero']['translations'] = CmsItem::filledTranslations($data['hero']['translations']);
        }
        foreach ($data['thai_journey']['scenes'] ?? [] as $i => $scene) {
            if (isset($scene['translations'])) {
                $data['thai_journey']['scenes'][$i]['translations'] = CmsItem::filledTranslations($scene['translations']);
            }
        }
        foreach ($data as $key => $value) {
            Setting::put($key, array_replace(Setting::get($key), $value), $request->user()->id);
        }
        ActivityLog::record('cms.settings_updated', null, 'แก้ไขข้อมูลเว็บไซต์: '.implode(', ', array_keys($data)));

        return $this->settings();
    }

    // ---------- Announcements / promotions / FAQ ----------

    public function items(Request $request)
    {
        $q = CmsItem::orderBy('type')->orderBy('sort')->orderByDesc('id');
        if ($t = $request->query('type')) {
            $q->where('type', $t);
        }

        return response()->json($q->get()->map->toAdminArray());
    }

    private function itemRules(): array
    {
        return [
            'type' => ['required', Rule::in(CmsItem::TYPES)],
            'title' => ['required', 'string', 'max:200'],
            'body' => ['nullable', 'string', 'max:5000'],
            'link_url' => ['nullable', 'string', 'max:255', 'regex:#^(https?://|/)#'],
            'image_url' => ['nullable', 'string', 'max:255', 'regex:#^(https?://|/)#'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'is_published' => ['boolean'],
            'sort' => ['integer', 'between:0,999'],
            ...CmsItem::translationRules('translations', ['title' => ['string', 'max:250'], 'body' => ['string', 'max:6000']]),
        ];
    }

    /** Browsers send the start and end in UTC, and times are stored without an offset: turn them into Thai time first. */
    private function itemData(Request $request): array
    {
        $data = $request->validate($this->itemRules());
        if (array_key_exists('translations', $data)) {
            $data['translations'] = CmsItem::filledTranslations($data['translations']);
        }
        foreach (['starts_at', 'ends_at'] as $key) {
            if (! empty($data[$key])) {
                $data[$key] = Carbon::parse($data[$key])->timezone(config('app.timezone'));
            }
        }

        return $data;
    }

    public function storeItem(Request $request)
    {
        $item = CmsItem::create($this->itemData($request));
        ActivityLog::record('cms.item_created', $item, "เพิ่ม {$item->type}: {$item->title}");

        return response()->json($item->toAdminArray(), 201);
    }

    public function updateItem(Request $request, CmsItem $item)
    {
        $item->update($this->itemData($request));
        ActivityLog::record('cms.item_updated', $item, "แก้ไข {$item->type}: {$item->title}");

        return response()->json($item->toAdminArray());
    }

    public function destroyItem(CmsItem $item)
    {
        $item->delete();
        ActivityLog::record('cms.item_deleted', null, "ลบ {$item->type}: {$item->title}");

        return response()->json(['ok' => true]);
    }
}
