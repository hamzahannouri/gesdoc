<?php

namespace App\Services\Saas\Payments;

use App\Models\SubscriptionInvoice;

/**
 * SP-05: how a cabinet pays GesDoc. No real card provider is wired yet: a provider
 * (CMI, a Moroccan PSP) is added as one more implementation once the contract exists.
 */
interface PaymentGateway
{
    public function name(): string;

    public function available(): bool;

    /** Starts the payment. A gateway that confirms at once marks the invoice paid itself. */
    public function start(SubscriptionInvoice $invoice, array $input): PaymentResult;
}
