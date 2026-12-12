<?php

/*
 * Only the values this app overrides; Laravel merges the rest from its
 * framework defaults. The framework default timezone is fixed to UTC, so it
 * must be set here for "today", reports and dispatch to use Thai time.
 */
return [
    'timezone' => env('APP_TIMEZONE', 'Asia/Bangkok'),
    'locale' => env('APP_LOCALE', 'th'),
    'fallback_locale' => env('APP_FALLBACK_LOCALE', 'en'),

    // Addresses of the servers in front of this API (comma separated): the website server, load balancer.
    // Only list servers you run: a trusted address can state any visitor address.
    'trusted_proxies' => array_values(array_filter(array_map('trim', explode(',', (string) env('TRUSTED_PROXIES', '127.0.0.1,::1'))))),
];
