<?php

/*
 * Delivery gateway per channel. Only "simulated" exists today: messages are
 * saved in the inbox but not sent to LINE / Messenger / WhatsApp / WeChat / SMS.
 * To go live, add a class implementing App\Services\Omni\ChannelGateway, map it
 * in Omnichannel::gateway() and set e.g. OMNI_LINE_GATEWAY=line here. Keep API
 * keys in .env, never in the database or the CMS.
 */
return [
    'gateways' => [
        'line' => env('OMNI_LINE_GATEWAY', 'simulated'),
        'facebook' => env('OMNI_FACEBOOK_GATEWAY', 'simulated'),
        'whatsapp' => env('OMNI_WHATSAPP_GATEWAY', 'simulated'),
        'wechat' => env('OMNI_WECHAT_GATEWAY', 'simulated'),
        'sms' => env('OMNI_SMS_GATEWAY', 'simulated'),
    ],
];
