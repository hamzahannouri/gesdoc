<?php

namespace App\Services\Saas\Payments;

use App\Models\SubscriptionInvoice;

/** Bank transfer: the cabinet gives its transfer reference, GesDoc staff confirm it in the console. */
class TransferGateway implements PaymentGateway
{
    public function name(): string
    {
        return 'transfer';
    }

    public function available(): bool
    {
        return true;
    }

    public function start(SubscriptionInvoice $invoice, array $input): PaymentResult
    {
        $invoice->update(['status' => 'pending', 'payment_method' => 'transfer', 'payment_reference' => $input['reference'] ?? null]);

        return new PaymentResult('pending', __('Virement signalé. Il sera confirmé à réception, en général sous 48 heures ouvrées.'));
    }
}
