<?php

namespace App\Services\Omni;

use App\Models\Conversation;

/** Stand-in until a channel is connected: the message is only stored in the inbox. */
class SimulatedGateway implements ChannelGateway
{
    public function send(Conversation $conversation, string $text): array
    {
        return ['delivery' => 'simulated'];
    }

    public function isLive(): bool
    {
        return false;
    }
}
