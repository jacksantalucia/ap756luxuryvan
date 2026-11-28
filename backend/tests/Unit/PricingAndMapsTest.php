<?php

namespace Tests\Unit;

use App\Models\Vehicle;
use App\Services\BeamPayment;
use App\Services\MapLinkParser;
use App\Services\PricingService;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class PricingAndMapsTest extends TestCase
{
    private function vehicle(): Vehicle
    {
        return new Vehicle([
            'base_fare' => 2900, 'included_km' => 20, 'price_per_km' => 22,
            'hourly_rate' => 1100, 'min_hours' => 4, 'daily_rate' => 7900, 'seats' => 6,
        ]);
    }

    public function test_transfer_without_coordinates_charges_base_fare(): void
    {
        $q = (new PricingService)->estimate($this->vehicle(), 'transfer', 'private', Carbon::parse('2026-12-01 10:00'), null, null, null);
        $this->assertSame(2900, $q['total']);
        $this->assertSame(870, $q['deposit']);
    }

    public function test_airport_night_transfer_adds_fees(): void
    {
        $from = ['lat' => 13.6900, 'lng' => 100.7501]; // Suvarnabhumi
        $to = ['lat' => 12.9236, 'lng' => 100.8825];   // Pattaya
        $q = (new PricingService)->estimate($this->vehicle(), 'transfer', 'airport', Carbon::parse('2026-12-01 23:30'), null, $from, $to);

        $this->assertGreaterThan(100, $q['distance_km']);
        $this->assertSame(0, $q['total'] % 10);
        $this->assertCount(4, $q['lines']); // base, extra km, airport, night
    }

    public function test_hourly_respects_minimum_hours(): void
    {
        $q = (new PricingService)->estimate($this->vehicle(), 'hourly', 'business', Carbon::parse('2026-12-01 09:00'), Carbon::parse('2026-12-01 11:00'), null, null);
        $this->assertSame(4400, $q['total']);
    }

    public function test_parses_google_maps_links(): void
    {
        $p = new MapLinkParser;
        $this->assertSame(13.69, $p->parse('https://www.google.com/maps/place/Suvarnabhumi/@13.69,100.7501,15z')['lat']);
        $this->assertSame(100.7501, $p->parse('https://www.google.com/maps/place/X/@1,2,15z/data=!3d13.69!4d100.7501')['lng']);
        $this->assertSame(13.7563, $p->parse('https://maps.google.com/?q=13.7563,100.5018')['lat']);
        $this->assertSame(12.9236, $p->parse('12.9236, 100.8825')['lat']);
        $this->assertNull($p->parse('https://evil.example.com/@13.69,100.75'));
    }

    public function test_beam_signature_verification(): void
    {
        $body = '{"chargeId":"abc"}';
        $key = base64_decode(config('services.beam.webhook_secret'));
        $sig = base64_encode(hash_hmac('sha256', $body, $key, true));

        $beam = new BeamPayment;
        $this->assertTrue($beam->verifySignature($body, $sig));
        $this->assertFalse($beam->verifySignature($body.' ', $sig));
    }
}
