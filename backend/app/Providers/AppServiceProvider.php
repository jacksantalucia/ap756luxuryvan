<?php

namespace App\Providers;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // AI chatbot model client (tests bind App\Services\Ai\FakeResponder instead).
        $this->app->singleton(\App\Services\Ai\ChatResponder::class, \App\Services\Ai\ClaudeResponder::class);
    }

    public function boot(): void
    {
        Model::shouldBeStrict(! $this->app->isProduction());
        JsonResource::withoutWrapping();

        // The website server passes on back office and Driver Portal calls. Take the visitor's address from the
        // proxies listed in TRUSTED_PROXIES, so login limits and the audit log are per person, not per server.
        TrustProxies::at(config('app.trusted_proxies'));

        // Windows PHP builds ship without a CA bundle, so every outgoing HTTPS call
        // (Google Maps link expansion, Beam API) failed with cURL error 60.
        // Trust the operating system's certificate store instead.
        if (PHP_OS_FAMILY === 'Windows' && defined('CURLSSLOPT_NATIVE_CA')) {
            Http::globalOptions(['curl' => [CURLOPT_SSL_OPTIONS => CURLSSLOPT_NATIVE_CA]]);
        }
    }
}
