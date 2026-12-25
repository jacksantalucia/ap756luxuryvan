<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Payment;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Beam Checkout integration (https://docs.beamcheckout.com).
 *
 * Uses Payment Links: we create a hosted checkout restricted to the method the
 * customer picked (Credit/Debit Card or Thai QR PromptPay) and redirect to it.
 * Card data never touches our servers. Final status arrives via webhook.
 *
 * Without BEAM_MERCHANT_ID / BEAM_API_KEY the class runs in mock mode and returns
 * a local fake checkout URL on the frontend, so the whole flow can be demoed.
 */
class BeamPayment
{
    public function isMock(): bool
    {
        return blank(config('services.beam.merchant_id')) || blank(config('services.beam.api_key'));
    }

    /** @return array{id: string, url: string} */
    public function createPaymentLink(Payment $payment, Booking $booking): array
    {
        $frontend = rtrim(config('services.frontend_url'), '/');
        $returnUrl = "{$frontend}{$booking->customerPath()}&payment={$payment->id}";

        if ($this->isMock()) {
            return [
                'id' => 'mock_'.$payment->id,
                'url' => "{$frontend}/payment/mock?payment={$payment->id}&method={$payment->method}&amount={$payment->amountBaht()}&return=".urlencode($returnUrl),
            ];
        }

        $vehicleName = $booking->vehicle->name;
        $payload = [
            'order' => [
                'currency' => 'THB',
                'netAmount' => (int) $payment->amount_satang,
                'referenceId' => $payment->reference_id,
                'description' => "AP756 Luxury Van {$booking->code} ({$vehicleName})",
                'orderItems' => [[
                    'itemName' => ($payment->plan === 'deposit' ? __('มัดจำ').' ' : '').$vehicleName,
                    'description' => "{$booking->pickup_address} → {$booking->dropoff_address}",
                    'price' => (int) $payment->amount_satang,
                    'quantity' => 1,
                    'productId' => $booking->code,
                ]],
            ],
            'linkSettings' => [
                'card' => ['isEnabled' => $payment->method === 'card'],
                'qrPromptPay' => ['isEnabled' => $payment->method === 'qr_promptpay'],
            ],
            'collectDeliveryAddress' => false,
            'redirectUrl' => $returnUrl,
            'expiresAt' => now()->addMinutes(config('services.beam.link_ttl', 30))->toIso8601ZuluString('millisecond'),
        ];

        $res = Http::baseUrl(rtrim(config('services.beam.base_url'), '/'))
            ->withBasicAuth(config('services.beam.merchant_id'), config('services.beam.api_key'))
            ->acceptJson()
            ->timeout(15)
            ->post('/api/v1/payment-links', $payload);

        if ($res->failed() || ! $res->json('url')) {
            report(new RuntimeException('Beam create payment link failed: '.$res->status().' '.$res->body()));
            throw new RuntimeException(__('ไม่สามารถสร้างรายการชำระเงินได้ กรุณาลองใหม่อีกครั้ง'));
        }

        return [
            'id' => (string) ($res->json('id') ?? $res->json('paymentLinkId')),
            'url' => (string) $res->json('url'),
        ];
    }

    /**
     * base64(HMAC-SHA256(base64_decode(secret), rawBody)) === X-Beam-Signature
     */
    public function verifySignature(string $rawBody, ?string $signature): bool
    {
        $secret = config('services.beam.webhook_secret');
        if (blank($secret) || blank($signature)) {
            return false;
        }
        $key = base64_decode($secret, true);
        if ($key === false) {
            return false;
        }
        $expected = base64_encode(hash_hmac('sha256', $rawBody, $key, true));

        return hash_equals($expected, trim($signature));
    }
}
