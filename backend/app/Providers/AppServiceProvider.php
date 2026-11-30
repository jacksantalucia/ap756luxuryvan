<?php

namespace App\Providers;

use Illuminate\Database\Eloquent\Model;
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

        // Windows PHP builds ship without a CA bundle, so every outgoing HTTPS call
        // (Google Maps link expansion, Beam API) failed with cURL error 60.
        // Trust the operating system's certificate store instead.
        if (PHP_OS_FAMILY === 'Windows' && defined('CURLSSLOPT_NATIVE_CA')) {
            Http::globalOptions(['curl' => [CURLOPT_SSL_OPTIONS => CURLSSLOPT_NATIVE_CA]]);
        }
    }
}
