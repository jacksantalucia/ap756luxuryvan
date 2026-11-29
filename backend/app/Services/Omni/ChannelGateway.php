<?php

namespace App\Services\Omni;

use App\Models\Conversation;

/** Sends one text message to a customer on a messaging platform. */
interface ChannelGateway
{
    /** @return array{delivery: 'sent'|'simulated'|'failed', error?: string} */
    public function send(Conversation $conversation, string $text): array;

    /** True when messages really leave the system. */
    public function isLive(): bool;
}
