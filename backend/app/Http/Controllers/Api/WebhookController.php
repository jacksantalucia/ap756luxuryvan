<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Services\BeamPayment;
use App\Services\PaymentSettlement;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class WebhookController extends Controller
{
    /**
     * Beam webhook receiver. Configure in Lighthouse > Developers > Webhook Settings:
     *   URL: {APP_URL}/api/webhooks/beam   events: payment_link.paid, charge.succeeded, charge.failed
     */
    public function beam(Request $request, BeamPayment $beam, PaymentSettlement $settlement)
    {
        $raw = $request->getContent();
        if (! $beam->verifySignature($raw, $request->header('X-Beam-Signature'))) {
            Log::warning('Beam webhook rejected: bad signature');

            return response()->json(['message' => 'invalid signature'], 401);
        }

        $event = (string) $request->header('X-Beam-Event');
        $body = json_decode($raw, true) ?: [];

        $payment = $this->findPayment($body);
        if (! $payment) {
            Log::info('Beam webhook for unknown payment', ['event' => $event]);

            return response()->json(['ok' => true]); // ack so Beam stops retrying
        }

        match ($event) {
            'payment_link.paid' => $settlement->markPaid($payment, $body),
            'charge.succeeded' => ($body['status'] ?? null) === 'SUCCEEDED'
                ? $settlement->markPaid($payment, $body, $body['chargeId'] ?? null)
                : null,
            'charge.failed' => $settlement->markFailed($payment, $body),
            default => null,
        };

        return response()->json(['ok' => true]);
    }

    private function findPayment(array $body): ?Payment
    {
        $linkId = $body['paymentLinkId'] ?? (($body['source'] ?? null) === 'PAYMENT_LINK' ? ($body['sourceId'] ?? null) : null);
        if ($linkId && $p = Payment::where('payment_link_id', $linkId)->first()) {
            return $p;
        }

        $ref = $body['order']['referenceId'] ?? $body['referenceId'] ?? null;

        return $ref ? Payment::where('reference_id', $ref)->first() : null;
    }
}
