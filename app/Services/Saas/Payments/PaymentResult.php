<?php

namespace App\Services\Saas\Payments;

final class PaymentResult
{
    public function __construct(
        public readonly string $status,   // paid, pending, failed
        public readonly ?string $message = null,
        public readonly ?string $redirect = null,
    ) {}
}
