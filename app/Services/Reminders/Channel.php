<?php

namespace App\Services\Reminders;

/** A way to reach a patient (SMS provider, WhatsApp Business API, e-mail). */
interface Channel
{
    public function name(): string;

    public function send(string $recipient, string $body): SendResult;
}
