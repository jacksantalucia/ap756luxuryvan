<?php

namespace App\Services\Ai;

/** The model's reply for one call: text, tool calls, and the raw content to send back next turn. */
final class AiTurn
{
    /**
     * @param  string|null  $stopReason  end_turn | tool_use | max_tokens | refusal | ...
     * @param  list<array{id: string, name: string, input: array}>  $toolCalls
     * @param  mixed  $assistantContent  content blocks to append unchanged as the assistant turn
     */
    public function __construct(
        public readonly ?string $stopReason,
        public readonly string $text,
        public readonly array $toolCalls,
        public readonly mixed $assistantContent,
    ) {}
}
