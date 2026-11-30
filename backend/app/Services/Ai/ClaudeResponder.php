<?php

namespace App\Services\Ai;

use Anthropic\Client;

/**
 * Claude via the official PHP SDK (Messages API, beta namespace for refusal fallbacks).
 *  - prompt caching: top-level cache_control caches tools + system + earlier turns;
 *  - low effort by default: short customer-service replies, fast and cheap;
 *  - fallbacks "default": if a safety classifier declines, the server retries on a fallback model.
 */
class ClaudeResponder implements ChatResponder
{
    private ?Client $client = null;

    public function isAvailable(): bool
    {
        return filled(config('services.anthropic.key'));
    }

    public function respond(string $system, array $tools, array $messages): AiTurn
    {
        $options = ['timeout' => 60, 'maxRetries' => 2];
        // Windows PHP builds ship without a CA bundle: trust the OS certificate store (same as AppServiceProvider).
        if (PHP_OS_FAMILY === 'Windows' && defined('CURLSSLOPT_NATIVE_CA')) {
            $options['transporter'] = new \GuzzleHttp\Client(['curl' => [CURLOPT_SSL_OPTIONS => CURLSSLOPT_NATIVE_CA]]);
        }
        $this->client ??= new Client(apiKey: config('services.anthropic.key'), requestOptions: $options);

        $res = $this->client->beta->messages->create(
            model: config('services.anthropic.model', 'claude-opus-5-5'),
            maxTokens: 4000,
            system: $system,
            tools: $tools,
            messages: $messages,
            cacheControl: ['type' => 'ephemeral'],
            outputConfig: ['effort' => config('services.anthropic.effort', 'low')],
            fallbacks: 'default',
            betas: ['server-side-fallback-2026-07-01'],
        );

        $text = '';
        $calls = [];
        foreach ($res->content as $block) {
            if ($block->type === 'text') {
                $text .= $block->text;
            } elseif ($block->type === 'tool_use') {
                $calls[] = ['id' => $block->id, 'name' => $block->name, 'input' => (array) $block->input];
            }
        }

        return new AiTurn($res->stopReason, trim($text), $calls, $res->content);
    }
}
