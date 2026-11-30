<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Payment;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VehicleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Customer side of the flow: book on the website, pay in mock mode, see the status page. */
class PublicBookingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([VehicleSeeder::class, RoleSeeder::class]);
    }

    private function book(): string
    {
        return $this->postJson('/api/bookings', [
            'vehicle' => 'toyota-alphard-40',
            'service_type' => 'airport',
            'rental_type' => 'transfer',
            'pickup_at' => now()->addDays(3)->setTime(9, 0)->toIso8601String(),
            'passengers' => 2,
            'customer_name' => 'ทดสอบ เว็บ',
            'phone' => '080-000-0099',
            'pickup_address' => 'สุขุมวิท 24',
            'dropoff_address' => 'สุวรรณภูมิ',
        ])->assertCreated()->assertJsonPath('status', 'pending_payment')->json('code');
    }

    private function pay(string $code, string $plan): int
    {
        return $this->postJson("/api/bookings/$code/payments", ['method' => 'qr_promptpay', 'plan' => $plan])->assertCreated()->json('payment_id');
    }

    public function test_booking_deposit_and_balance_after_the_trip(): void
    {
        $code = $this->book();
        $b = Booking::where('code', $code)->firstOrFail();
        $this->assertSame('web', $b->source);

        $this->postJson('/api/payments/'.$this->pay($code, 'deposit').'/mock-complete')->assertOk();
        $this->getJson("/api/bookings/$code")->assertOk()
            ->assertJsonPath('status', 'deposit_paid')
            ->assertJsonPath('paid_amount', $b->depositAmount())
            ->assertJsonPath('price_confirmed', false);

        // Trip done with a balance left: the customer can still pay it.
        $b->update(['status' => Booking::STATUS_COMPLETED]);
        $this->postJson('/api/payments/'.$this->pay($code, 'full').'/mock-complete')->assertOk();
        $this->getJson("/api/bookings/$code")->assertJsonPath('outstanding', 0)->assertJsonPath('status', 'completed');
        $this->postJson("/api/bookings/$code/payments", ['method' => 'card', 'plan' => 'full'])->assertStatus(409); // nothing left to pay
    }

    public function test_cancelled_bookings_cannot_be_paid_and_staff_price_wording_stays_internal(): void
    {
        $code = $this->book();
        $b = Booking::where('code', $code)->firstOrFail();
        $b->update(['price_adjustments' => [['label' => Booking::PRICE_OVERRIDE_LABEL, 'amount' => 200]], 'price_status' => 'confirmed']);

        $res = $this->getJson("/api/bookings/$code")->assertOk()->assertJsonPath('price_confirmed', true);
        $labels = array_column($res->json('price_breakdown'), 'label');
        $this->assertNotContains(Booking::PRICE_OVERRIDE_LABEL, $labels);
        $this->assertContains('ปรับราคาตามที่ทีมงานยืนยัน', $labels);

        $b->update(['status' => Booking::STATUS_CANCELLED]);
        $this->postJson("/api/bookings/$code/payments", ['method' => 'card', 'plan' => 'full'])->assertStatus(409);
        $this->assertSame(0, Payment::where('booking_id', $b->id)->count());
    }
}
