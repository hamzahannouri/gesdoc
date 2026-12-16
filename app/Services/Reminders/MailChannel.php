<?php

namespace App\Services\Reminders;

use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Mail;
use Throwable;

class MailChannel implements Channel
{
    public function __construct(private string $subject) {}

    public function name(): string
    {
        return 'mail';
    }

    public function send(string $recipient, string $body): SendResult
    {
        try {
            Mail::raw($body, fn (Message $m) => $m->to($recipient)->subject($this->subject));
        } catch (Throwable $e) {
            return SendResult::failed(mb_substr($e->getMessage(), 0, 200));
        }

        return SendResult::sent();
    }
}
