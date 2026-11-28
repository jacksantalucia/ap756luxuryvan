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
];
