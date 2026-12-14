<?php

namespace App\Services\Saas\Payments;

use App\Models\SubscriptionInvoice;
use App\Services\Saas\SubscriptionService;
use Illuminate\Support\Str;

/**
 * Card payment stand-in for tests and demos: it never talks to a bank and accepts every payment.
 * Only on when GESDOC_CARD_DRIVER=fake; never in production.
 */
class FakeCardGateway implements PaymentGateway
{
    public function name(): string
    {
        return 'card';
    }

    public function available(): bool
    {
        return config('gesdoc.saas.card_driver') === 'fake' && ! app()->isProduction();
    }

    public function start(SubscriptionInvoice $invoice, array $input): PaymentResult
    {
        app(SubscriptionService::class)->markPaid($invoice, 'card', 'FAKE-'.Str::upper(Str::random(10)));

        return new PaymentResult('paid', __('Paiement accepté.'));
    }
}
