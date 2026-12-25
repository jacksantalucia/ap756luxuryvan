<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\CmsItem;
use App\Models\Role;
use App\Models\User;
use App\Models\Vehicle;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VehicleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/** The website in English and Chinese: messages from the API, and translations staff enter in the CMS. */
class SiteLanguageTest extends TestCase
{
    use RefreshDatabase;

    private const PW = 'Correct-Horse-2026';

    private string $token = '';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleSeeder::class, RoleSeeder::class]);
        Cache::flush();
    }

    private function staff()
    {
        if ($this->token === '') {
            $u = User::create(['name' => 'Editor', 'email' => 'editor@test.local', 'password' => self::PW, 'role_id' => Role::where('key', 'content_editor')->value('id')]);
            $res = $this->postJson('/api/admin/auth/login', ['email' => $u->email, 'password' => self::PW])->assertOk();
            $this->token = collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === config('rbac.cookie'))->getValue();
        }

        return $this->withCredentials()->withUnencryptedCookie(config('rbac.cookie'), $this->token)->withHeader('X-Requested-With', 'XMLHttpRequest');
    }

    private function trip(array $extra = []): array
    {
        return $extra + [
            'vehicle' => 'toyota-alphard-40', 'service_type' => 'airport', 'rental_type' => 'transfer',
            'pickup_at' => now()->addDays(3)->setTime(23, 0)->toIso8601String(), 'passengers' => 2,
            'customer_name' => 'Test Guest', 'phone' => '+8613800138000', 'pickup_address' => 'Suvarnabhumi Airport', 'dropoff_address' => 'Pattaya',
        ];
    }

    public function test_messages_are_in_the_language_of_the_page(): void
    {
        $try = fn (string $lang) => $this->postJson("/api/bookings/lookup$lang", ['code' => 'APNOPE00', 'phone' => '0811111111'])->assertStatus(422)->json('message');
        $this->assertSame('The booking code or phone number is not correct', $try('?lang=en'));
        $this->assertSame('预订编号或电话号码不正确', $try('?lang=zh'));
        // One visitor's language must not stay for the next, and an unknown one is Thai.
        $this->assertSame('รหัสการจองหรือเบอร์โทรไม่ถูกต้อง', $try(''));
        $this->assertSame('รหัสการจองหรือเบอร์โทรไม่ถูกต้อง', $try('?lang=fr'));

        $this->getJson('/api/bookings/APNOPE00?lang=en')->assertForbidden()->assertJsonPath('message', 'Please confirm with your booking code and phone number');
    }

    public function test_warnings_about_a_field_are_translated_with_its_name(): void
    {
        $bad = $this->trip(['customer_name' => '', 'phone' => '12', 'pickup_at' => now()->addMinutes(5)->toIso8601String()]);
        $this->postJson('/api/bookings?lang=en', $bad)->assertStatus(422)
            ->assertJsonPath('errors.customer_name.0', 'Please enter the full name.')
            ->assertJsonPath('errors.pickup_at.0', 'Please book at least 2 hours ahead');
        $this->postJson('/api/bookings?lang=zh', $bad)->assertStatus(422)
            ->assertJsonPath('errors.customer_name.0', '请填写姓名')
            ->assertJsonPath('errors.pickup_at.0', '请至少提前 2 小时预订');
        $this->postJson('/api/bookings', $bad)->assertStatus(422)->assertJsonPath('errors.customer_name.0', 'กรุณากรอก ชื่อ-นามสกุล');

        $this->postJson('/api/bookings?lang=en', $this->trip(['passengers' => 20]))->assertStatus(422)
            ->assertJsonPath('errors.passengers.0', 'Toyota ALPHARD 40 seats up to 6 guests');

        foreach (['en', 'zh'] as $lang) {
            $left = json_encode($this->postJson("/api/agents/apply?lang=$lang", [])->assertStatus(422)->json(), JSON_UNESCAPED_UNICODE);
            $this->assertDoesNotMatchRegularExpression('/[ก-๛]/u', $left);
        }
    }

    public function test_a_booking_made_in_another_language_is_stored_like_a_thai_one(): void
    {
        $thai = $this->postJson('/api/bookings', $this->trip())->assertCreated();
        $english = $this->postJson('/api/bookings?lang=en', $this->trip())->assertCreated();

        $lines = fn ($res) => Booking::where('code', $res->json('code'))->firstOrFail()->price_breakdown;
        $this->assertSame($lines($thai), $lines($english));
        $this->assertStringContainsString('ค่าบริการเริ่มต้น', $lines($english)[0]['label']);
        $this->assertSame($thai->json('price_breakdown'), $english->json('price_breakdown'));
    }

    public function test_every_message_has_an_english_and_a_chinese_text(): void
    {
        $texts = fn (string $lang) => json_decode(file_get_contents(lang_path("$lang.json")), true, flags: JSON_THROW_ON_ERROR);
        [$en, $zh] = [$texts('en'), $texts('zh')];
        $this->assertSame(array_keys($en), array_keys($zh));
        $this->assertSame([], array_filter([...$en, ...$zh], fn ($x) => preg_match('/[ก-๛]/u', $x)));

        $files = [base_path('bootstrap/app.php'), ...iterator_to_array(new \CallbackFilterIterator(
            new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(app_path())), fn ($f) => $f->getExtension() === 'php'), false)];
        foreach ($files as $file) {
            preg_match_all("/__\\('([^']+)'/u", file_get_contents((string) $file), $m);
            foreach ($m[1] as $text) {
                $this->assertArrayHasKey($text, $en, (string) $file);
            }
        }
    }

    public function test_staff_translate_a_vehicle(): void
    {
        $v = Vehicle::where('slug', 'toyota-alphard-40')->firstOrFail();
        $this->getJson('/api/vehicles/toyota-alphard-40')->assertOk()->assertJsonPath('translations', null)->assertJsonPath('tagline', $v->tagline);

        $this->staff()->putJson("/api/admin/cms/vehicles/{$v->id}", ['translations' => [
            'en' => ['tagline' => 'Sit back', 'description' => '', 'amenities' => ['Wi-Fi', 'Massage']],
            'zh' => ['tagline' => '', 'amenities' => []],
        ]])->assertOk();

        // What was left empty is not stored, and the Thai text stays as it was.
        $this->getJson('/api/vehicles/toyota-alphard-40')->assertOk()->assertJsonPath('tagline', $v->tagline)
            ->assertJsonPath('translations', ['en' => ['tagline' => 'Sit back', 'amenities' => ['Wi-Fi', 'Massage']]]);
        $listed = collect($this->staff()->getJson('/api/admin/cms/vehicles')->assertOk()->json())->firstWhere('id', $v->id);
        $this->assertSame('Sit back', $listed['translations']['en']['tagline']);

        // Saving the rest of the vehicle leaves translations alone; clearing them all takes them away.
        $this->staff()->putJson("/api/admin/cms/vehicles/{$v->id}", ['tagline' => 'ใหม่'])->assertOk();
        $this->assertSame('Sit back', $v->fresh()->translations['en']['tagline']);
        $this->staff()->putJson("/api/admin/cms/vehicles/{$v->id}", ['translations' => ['en' => ['tagline' => '']]])->assertOk();
        $this->assertNull($v->fresh()->translations);

        $this->staff()->putJson("/api/admin/cms/vehicles/{$v->id}", ['translations' => ['en' => ['tagline' => str_repeat('x', 201)]]])->assertStatus(422);
    }

    public function test_staff_translate_promotions_the_headline_and_thai_journey(): void
    {
        $item = ['type' => 'promotion', 'title' => 'ลด 20%', 'body' => 'ถึงสิ้นเดือน', 'is_published' => true, 'sort' => 0];
        $this->staff()->postJson('/api/admin/cms/items', $item + ['translations' => ['en' => ['title' => '20% off', 'body' => null], 'zh' => null]])->assertCreated()
            ->assertJsonPath('translations', ['en' => ['title' => '20% off']]);
        CmsItem::create($item); // as made before translations existed

        $settings = $this->staff()->getJson('/api/admin/cms/settings')->assertOk()->json();
        $scenes = $settings['thai_journey']['scenes'];
        $scenes[0]['translations'] = ['zh' => ['city' => '曼谷', 'perks' => ['接机']]];
        $this->staff()->putJson('/api/admin/cms/settings', [
            'hero' => ['title' => $settings['hero']['title'], 'translations' => ['en' => ['title' => 'Ride in style', 'subtitle' => '']]],
            'thai_journey' => ['enabled' => true, 'scenes' => $scenes],
        ])->assertOk();

        $site = $this->getJson('/api/site')->assertOk()->json();
        $this->assertEqualsCanonicalizing([['en' => ['title' => '20% off']], null], array_column($site['promotions'], 'translations'));
        $this->assertSame(['ลด 20%', 'ลด 20%'], array_column($site['promotions'], 'title'));
        $this->assertSame(['en' => ['title' => 'Ride in style']], $site['hero']['translations']);
        $this->assertSame($settings['hero']['title'], $site['hero']['title']);
        $this->assertSame(['zh' => ['city' => '曼谷', 'perks' => ['接机']]], $site['thai_journey']['scenes'][0]['translations']);
        $this->assertSame('กรุงเทพฯ', $site['thai_journey']['scenes'][0]['city']);
    }
}
