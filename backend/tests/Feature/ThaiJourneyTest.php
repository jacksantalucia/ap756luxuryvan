<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\Setting;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/** Homepage Thai Journey band: province scenes switched on/off, reordered and edited from the CMS. */
class ThaiJourneyTest extends TestCase
{
    use RefreshDatabase;

    private const PW = 'Correct-Horse-2026';

    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        Cache::flush();
        $u = User::create(['name' => 'Editor', 'email' => 'editor@test.local', 'password' => self::PW, 'role_id' => Role::where('key', 'content_editor')->value('id')]);
        $res = $this->postJson('/api/admin/auth/login', ['email' => $u->email, 'password' => self::PW])->assertOk();
        $this->token = collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === config('rbac.cookie'))->getValue();
    }

    private function as()
    {
        return $this->withCredentials()->withUnencryptedCookie(config('rbac.cookie'), $this->token)->withHeader('X-Requested-With', 'XMLHttpRequest');
    }

    private function scenes(): array
    {
        return $this->as()->getJson('/api/admin/cms/settings')->assertOk()->json('thai_journey.scenes');
    }

    public function test_all_provinces_show_by_default(): void
    {
        $this->getJson('/api/site')->assertOk()
            ->assertJsonPath('thai_journey.scenes.*.key', ['bangkok', 'pattaya', 'khaoyai', 'huahin', 'chiangmai']);
    }

    public function test_cms_hides_reorders_and_edits_scenes(): void
    {
        $s = collect($this->scenes())->keyBy('key');
        $s['pattaya'] = ['enabled' => false] + $s['pattaya'];
        $s['chiangmai'] = ['title' => 'ขึ้นดอยสุเทพ'] + $s['chiangmai'];
        $order = [$s['chiangmai'], $s['bangkok'], $s['pattaya'], $s['huahin'], $s['khaoyai']];

        $this->as()->putJson('/api/admin/cms/settings', ['thai_journey' => ['enabled' => true, 'scenes' => $order]])->assertOk()
            ->assertJsonPath('thai_journey.scenes.0.key', 'chiangmai');

        $this->getJson('/api/site')->assertOk()
            ->assertJsonPath('thai_journey.scenes.*.key', ['chiangmai', 'bangkok', 'huahin', 'khaoyai'])
            ->assertJsonPath('thai_journey.scenes.0.title', 'ขึ้นดอยสุเทพ')
            ->assertJsonMissingPath('thai_journey.scenes.0.enabled');
    }

    public function test_turning_the_band_off_sends_no_scenes(): void
    {
        $this->as()->putJson('/api/admin/cms/settings', ['thai_journey' => ['enabled' => false, 'scenes' => $this->scenes()]])->assertOk();
        $this->getJson('/api/site')->assertOk()->assertJsonPath('thai_journey.scenes', []);
    }

    public function test_unknown_or_duplicate_provinces_are_rejected(): void
    {
        $scenes = $this->scenes();
        $bad = $scenes;
        $bad[0]['key'] = 'phuket';
        $this->as()->putJson('/api/admin/cms/settings', ['thai_journey' => ['enabled' => true, 'scenes' => $bad]])
            ->assertStatus(422)->assertJsonValidationErrors('thai_journey.scenes.0.key');
        $dup = $scenes;
        $dup[1]['key'] = $dup[0]['key'];
        $this->as()->putJson('/api/admin/cms/settings', ['thai_journey' => ['enabled' => true, 'scenes' => $dup]])->assertStatus(422);
    }

    public function test_a_scene_added_later_goes_in_its_place_and_keeps_saved_edits(): void
    {
        $saved = [
            ['key' => 'bangkok', 'enabled' => true, 'title' => 'แก้แล้ว'],
            ['key' => 'pattaya', 'enabled' => true],
            ['key' => 'huahin', 'enabled' => true],
            ['key' => 'chiangmai', 'enabled' => true],
        ];
        Setting::put('thai_journey', ['enabled' => true, 'scenes' => $saved]);
        $this->getJson('/api/site')->assertOk()
            ->assertJsonPath('thai_journey.scenes.*.key', ['bangkok', 'pattaya', 'khaoyai', 'huahin', 'chiangmai'])
            ->assertJsonPath('thai_journey.scenes.0.title', 'แก้แล้ว');

        // Reordered by hand: it still follows Pattaya.
        Setting::put('thai_journey', ['enabled' => true, 'scenes' => [$saved[3], $saved[1], $saved[0], $saved[2]]]);
        $this->getJson('/api/site')->assertJsonPath('thai_journey.scenes.*.key', ['chiangmai', 'pattaya', 'khaoyai', 'bangkok', 'huahin']);
    }

    public function test_scenes_missing_from_saved_settings_come_back_in_their_places(): void
    {
        Setting::put('thai_journey', ['enabled' => true, 'scenes' => [['key' => 'huahin', 'enabled' => false]]]);
        $keys = array_column($this->scenes(), 'key');
        $this->assertSame(['bangkok', 'pattaya', 'khaoyai', 'huahin', 'chiangmai'], $keys);
        $this->getJson('/api/site')->assertJsonPath('thai_journey.scenes.*.key', ['bangkok', 'pattaya', 'khaoyai', 'chiangmai']);
    }
}
