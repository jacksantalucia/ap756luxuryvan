<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Extracts coordinates (and place name when available) from what a customer
 * copied out of Google Maps.
 *
 * Handles:
 *  - full URLs with coordinates (…/@lat,lng…, !3dlat!4dlng, ?q=lat,lng, /search/lat,lng)
 *  - short links (maps.app.goo.gl / goo.gl/maps), expanded by following redirects
 *    across an allow-list of Google hosts only (SSRF protection)
 *  - text shared from the Google Maps mobile app ("Place name\nhttps://maps.app.goo.gl/…")
 *  - plain "lat, lng"
 *  - links that carry only a place name/address (e.g. maps.google.com?q=Siam+Paragon&ftid=…):
 *    the name is geocoded with OpenStreetMap Nominatim and flagged as approximate.
 */
class MapLinkParser
{
    private const ALLOWED_HOSTS = [
        'maps.app.goo.gl', 'goo.gl', 'g.co',
        'google.com', 'www.google.com', 'maps.google.com',
        'google.co.th', 'www.google.co.th', 'maps.google.co.th',
    ];

    private const SHORT_HOSTS = ['maps.app.goo.gl', 'goo.gl', 'g.co'];

    /** @return array{lat: float, lng: float, name: ?string, url: string, approximate: bool}|null */
    public function parse(string $input): ?array
    {
        $input = trim($input);
        if ($input === '') {
            return null;
        }

        // Plain "13.69, 100.75" (optionally surrounded by other text).
        if ($coords = $this->matchCoords($input, '/(?<![\d.])(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})(?![\d.])/')) {
            if (! preg_match('~https?://~i', $input)) {
                return [...$coords, 'name' => null, 'url' => $input, 'approximate' => false];
            }
        }

        // The Maps app shares "Name, address\nhttps://maps.app.goo.gl/xyz" — take the URL out.
        if (! preg_match('~https?://[^\s<>"\']+~i', $input, $m)) {
            return null;
        }
        $link = rtrim($m[0], '.,);]');
        $sharedText = trim(str_replace($m[0], '', $input));

        if (! $this->isAllowed($link)) {
            return null;
        }

        $url = $this->expand($link);
        $decoded = $this->decode($url);

        $coords = $this->matchCoords($decoded, '/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/')            // exact pin
            ?? $this->matchCoords($decoded, '/[?&](?:q|query|ll|destination|center|daddr|sll)=(-?\d+\.\d+)\s*,\s*\+?(-?\d+\.\d+)/')
            ?? $this->matchCoords($decoded, '/\/(?:search|dir|place)\/(-?\d+\.\d+)\s*,\s*\+?(-?\d+\.\d+)/')
            ?? $this->matchCoords($decoded, '/@(-?\d+\.\d+),(-?\d+\.\d+)/');                  // viewport centre

        $name = $this->placeName($decoded);

        if ($coords) {
            return [...$coords, 'name' => $name, 'url' => $url, 'approximate' => false];
        }

        // No coordinates in the link: look the place up by its name/address.
        $query = $name ?: ($sharedText !== '' ? $sharedText : null);
        if ($query && ($geo = $this->geocode($query))) {
            return [...$geo, 'name' => $name ?: $query, 'url' => $url, 'approximate' => true];
        }

        Log::info('Map link without resolvable coordinates', ['url' => $url]);

        return null;
    }

    private function decode(string $url): string
    {
        return str_replace('+', ' ', rawurldecode($url));
    }

    /** Place name from /maps/place/<name>/ or ?q=<text> (when q is not coordinates). */
    private function placeName(string $decoded): ?string
    {
        if (preg_match('#/maps/place/([^/@?]+)#', $decoded, $m)) {
            return trim($m[1]);
        }
        if (preg_match('#/maps/search/([^/@?]+)#', $decoded, $m) && ! preg_match('/^-?\d+\.\d+\s*,/', $m[1])) {
            return trim($m[1]);
        }
        if (preg_match('/[?&](?:q|query|destination|daddr)=([^&]+)/', $decoded, $m) && ! preg_match('/^-?\d+\.\d+\s*,/', $m[1])) {
            return trim($m[1]);
        }

        return null;
    }

    private function matchCoords(string $subject, string $pattern): ?array
    {
        if (! preg_match($pattern, $subject, $m)) {
            return null;
        }
        $lat = (float) $m[1];
        $lng = (float) $m[2];
        if (abs($lat) > 90 || abs($lng) > 180 || ($lat == 0.0 && $lng == 0.0)) {
            return null;
        }

        return ['lat' => round($lat, 7), 'lng' => round($lng, 7)];
    }

    private function host(string $url): string
    {
        return strtolower((string) parse_url($url, PHP_URL_HOST));
    }

    private function isAllowed(string $url): bool
    {
        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));

        return in_array($scheme, ['http', 'https'], true) && in_array($this->host($url), self::ALLOWED_HOSTS, true);
    }

    private function expand(string $url): string
    {
        if (! in_array($this->host($url), self::SHORT_HOSTS, true)) {
            return $url;
        }

        for ($hop = 0; $hop < 6; $hop++) {
            try {
                $res = Http::timeout(6)
                    ->withOptions(['allow_redirects' => false])
                    ->withHeaders([
                        'User-Agent' => 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Mobile Safari/537.36',
                        'Accept-Language' => 'th,en;q=0.8',
                        'Cookie' => 'CONSENT=YES+',
                    ])
                    ->get($url);
            } catch (\Throwable $e) {
                Log::warning('Map short-link expansion failed', ['url' => $url, 'error' => $e->getMessage()]);

                return $url;
            }

            $location = $res->header('Location');
            if (! $res->redirect() || ! $location) {
                return $url;
            }
            if (str_starts_with($location, '/')) {
                $location = parse_url($url, PHP_URL_SCHEME).'://'.$this->host($url).$location;
            }

            // EU-style consent interstitial: the real destination is in ?continue=
            if ($this->host($location) === 'consent.google.com') {
                parse_str((string) parse_url($location, PHP_URL_QUERY), $q);
                $location = $q['continue'] ?? '';
            }

            if (! $this->isAllowed($location)) {
                return $url;
            }
            $url = $location;

            // Stop as soon as we reach a full Maps URL; no need to load the page itself.
            if (! in_array($this->host($url), self::SHORT_HOSTS, true)) {
                return $url;
            }
        }

        return $url;
    }

    /** OpenStreetMap Nominatim lookup, limited to Thailand, cached for 30 days. */
    private function geocode(string $query): ?array
    {
        $query = mb_substr(trim(preg_replace('/\s+/', ' ', $query)), 0, 200);
        if (mb_strlen($query) < 3) {
            return null;
        }

        return Cache::remember('geocode:'.md5($query), now()->addDays(30), function () use ($query) {
            try {
                $res = Http::timeout(6)
                    ->withHeaders([
                        'User-Agent' => config('app.name', 'AP756 Luxury Van').' booking address lookup',
                        'Accept-Language' => 'th,en',
                    ])
                    ->get('https://nominatim.openstreetmap.org/search', [
                        'q' => $query,
                        'format' => 'jsonv2',
                        'limit' => 1,
                        'countrycodes' => 'th',
                    ]);
            } catch (\Throwable $e) {
                Log::warning('Geocoding failed', ['error' => $e->getMessage()]);

                return null;
            }

            $hit = $res->successful() ? ($res->json()[0] ?? null) : null;

            return $hit ? ['lat' => round((float) $hit['lat'], 7), 'lng' => round((float) $hit['lon'], 7)] : null;
        });
    }
}
