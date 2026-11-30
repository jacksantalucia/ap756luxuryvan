<?php

return [

    'beam' => [
        'base_url' => env('BEAM_BASE_URL', 'https://playground.api.beamcheckout.com'),
        'merchant_id' => env('BEAM_MERCHANT_ID'),
        'api_key' => env('BEAM_API_KEY'),
        'webhook_secret' => env('BEAM_WEBHOOK_SECRET'),
        'link_ttl' => (int) env('BEAM_LINK_TTL', 30),
    ],

    'frontend_url' => env('FRONTEND_URL', 'http://localhost:3000'),

    'booking' => [
        'deposit_percent' => (int) env('BOOKING_DEPOSIT_PERCENT', 30),
    ],

    // AI chatbot for the Omnichannel inbox. Without a key the bot stays off.
    'anthropic' => [
        'key' => env('ANTHROPIC_API_KEY'),
        'model' => env('OMNI_AI_MODEL', 'claude-opus-5-5'),
        'effort' => env('OMNI_AI_EFFORT', 'low'),
    ],

];
