<?php

namespace App\Jobs;

use App\Models\Conversation;
use App\Services\Ai\AiAgent;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Lets the AI bot answer a conversation's latest customer message (runs inline when QUEUE_CONNECTION=sync). */
class AiReplyJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(public int $conversationId) {}

    public function handle(AiAgent $agent): void
    {
        $c = Conversation::find($this->conversationId);
        if ($c) {
            $agent->handle($c);
        }
    }
}
