<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The website adds ?lang=en or ?lang=zh when it is read in English or Chinese, and gets messages in that language
 * (lang/en.json, lang/zh.json). Without it, as in the back office and the Driver Portal, everything is in Thai.
 * What is stored with a booking, such as its price lines, is Thai in every language.
 */
class UseSiteLanguage
{
    public function handle(Request $request, Closure $next): Response
    {
        $lang = $request->query('lang');
        if (! in_array($lang, ['en', 'zh'], true)) {
            return $next($request);
        }
        $before = app()->getLocale();
        app()->setLocale($lang);
        try {
            return $next($request);
        } finally {
            app()->setLocale($before);
        }
    }
}
