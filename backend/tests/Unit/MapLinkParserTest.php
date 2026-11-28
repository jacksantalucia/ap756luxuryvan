<?php

namespace Tests\Unit;

use App\Services\MapLinkParser;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class MapLinkParserTest extends TestCase
{
    public function test_short_link_is_expanded_to_pin_coordinates(): void
    {
        Http::fake([
            'maps.app.goo.gl/*' => Http::response('', 302, ['Location' => 'https://www.google.com/maps/place/Siam+Paragon/@13.7462,100.5347,17z/data=!3m1!4b1!4m6!3m5!8m2!3d13.7467785!4d100.534954?entry=tts']),
        ]);

        $r = (new MapLinkParser)->parse('https://maps.app.goo.gl/AbCdEf123');

        $this->assertSame(13.7467785, $r['lat']);   // exact pin (!3d/!4d), not the viewport centre
        $this->assertSame(100.534954, $r['lng']);
        $this->assertSame('Siam Paragon', $r['name']);
        $this->assertFalse($r['approximate']);
    }

    public function test_text_shared_from_maps_app_with_name_and_link(): void
    {
        Http::fake([
            'maps.app.goo.gl/*' => Http::response('', 302, ['Location' => 'https://www.google.com/maps/search/13.6900,+100.7501?entry=tts']),
        ]);

        $r = (new MapLinkParser)->parse("ท่าอากาศยานสุวรรณภูมิ\nhttps://maps.app.goo.gl/XyZ987");

        $this->assertSame(13.69, $r['lat']);
        $this->assertSame(100.7501, $r['lng']);
    }

    public function test_consent_interstitial_is_skipped(): void
    {
        $target = 'https://www.google.com/maps/place/X/@12.9236,100.8825,15z';
        Http::fake([
            'maps.app.goo.gl/*' => Http::response('', 302, ['Location' => 'https://consent.google.com/m?continue='.urlencode($target).'&gl=TH']),
        ]);

        $r = (new MapLinkParser)->parse('https://maps.app.goo.gl/consent1');

        $this->assertSame(12.9236, $r['lat']);
    }

    public function test_link_without_coordinates_falls_back_to_geocoding_the_place_name(): void
    {
        Http::fake([
            'maps.app.goo.gl/*' => Http::response('', 302, ['Location' => 'https://maps.google.com?q=Siam%20Paragon,%20991%20Rama%20I%20Rd,%20Bangkok&ftid=0x30e29ecf:0x1&entry=gps']),
            'nominatim.openstreetmap.org/*' => Http::response([['lat' => '13.7467785', 'lon' => '100.5349540']]),
        ]);

        $r = (new MapLinkParser)->parse('https://maps.app.goo.gl/NoCoords');

        $this->assertSame(13.7467785, $r['lat']);
        $this->assertTrue($r['approximate']);
        $this->assertStringContainsString('Siam Paragon', $r['name']);
        Http::assertSent(fn (Request $req) => str_contains($req->url(), 'nominatim') && str_contains($req->url(), 'countrycodes=th'));
    }

    public function test_redirect_to_non_google_host_is_not_followed(): void
    {
        Http::fake([
            'maps.app.goo.gl/*' => Http::response('', 302, ['Location' => 'http://169.254.169.254/@13.1,100.1']),
        ]);

        $this->assertNull((new MapLinkParser)->parse('https://maps.app.goo.gl/evil'));
        Http::assertSentCount(1);
    }

    public function test_network_failure_returns_null_instead_of_throwing(): void
    {
        Http::fake(fn () => throw new ConnectionException('cURL error 60'));

        $this->assertNull((new MapLinkParser)->parse('https://maps.app.goo.gl/down'));
    }
}
