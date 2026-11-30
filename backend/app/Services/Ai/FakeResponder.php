<?php

namespace App\Services\Ai;

/**
 * Scripted stand-in for Claude, used by tests and never by production code.
 * Queue turns with ->say() / ->callTool(); each respond() pops the next one and
 * records what the bot sent, so tests can assert on tool results.
 */
class FakeResponder implements ChatResponder
{
    /** @var list<AiTurn> */
    private array $turns = [];

    /** @var list<array> messages passed to each call */
    public array $calls = [];

    public bool $available = true;

    /** Runs before each scripted turn is returned (tests use it to simulate a message arriving mid-answer). */
    public ?\Closure $beforeTurn = null;

    public function isAvailable(): bool
    {
        return $this->available;
    }

    public function say(string $text): static
    {
        $this->turns[] = new AiTurn('end_turn', $text, [], [['type' => 'text', 'text' => $text]]);

        return $this;
    }

    public function callTool(string $name, array $input): static
    {
        $id = 'toolu_fake_'.count($this->turns);
        $this->turns[] = new AiTurn('tool_use', '', [['id' => $id, 'name' => $name, 'input' => $input]], [
            ['type' => 'tool_use', 'id' => $id, 'name' => $name, 'input' => $input],
        ]);

        return $this;
    }

    public function refuse(): static
    {
        $this->turns[] = new AiTurn('refusal', '', [], []);

        return $this;
    }

    public function respond(string $system, array $tools, array $messages): AiTurn
    {
        $this->calls[] = $messages;
        if ($this->beforeTurn) {
            ($this->beforeTurn)(count($this->calls));
        }

        return array_shift($this->turns) ?? new AiTurn('end_turn', '', [], []);
    }

    /** Tool results the bot sent back in the latest call, keyed by tool_use id order. */
    public function lastToolResults(): array
    {
        $last = end($this->calls) ?: [];
        $user = end($last) ?: [];
        $out = [];
        foreach ((array) ($user['content'] ?? []) as $block) {
            if (is_array($block) && ($block['type'] ?? null) === 'tool_result') {
                $out[] = json_decode($block['content'], true) ?? $block['content'];
            }
        }

        return $out;
    }
}
