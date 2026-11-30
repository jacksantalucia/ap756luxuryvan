<?php

namespace App\Services\Ai;

/** One model call in the bot's tool loop. Swappable so tests never call the real API. */
interface ChatResponder
{
    public function isAvailable(): bool;

    /**
     * @param  string  $system  stable system prompt (cached)
     * @param  array  $tools  tool definitions (SDK array shape, camelCase keys)
     * @param  array  $messages  conversation so far, alternating user/assistant
     */
    public function respond(string $system, array $tools, array $messages): AiTurn;
}
