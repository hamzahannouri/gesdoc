<?php

namespace App\Services\Reminders;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/** Writes the message to the application log instead of sending it (development, pilot without provider). */
class LogChannel implements Channel
{
    public function __construct(private string $channel) {}

    public function name(): string
    {
        return 'log';
    }

    public function send(string $recipient, string $body): SendResult
    {
        Log::info("[rappel {$this->channel}] à {$recipient} : {$body}");

        return SendResult::sent('log-'.Str::lower(Str::random(12)));
    }
}
