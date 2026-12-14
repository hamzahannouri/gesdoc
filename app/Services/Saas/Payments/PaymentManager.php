<?php

namespace App\Services\Saas\Payments;

use InvalidArgumentException;

class PaymentManager
{
    /** @var array<string,PaymentGateway> */
    private array $gateways = [];

    public function __construct()
    {
        $this->register(new TransferGateway);
        $this->register(new FakeCardGateway);
    }

    public function register(PaymentGateway $gateway): void
    {
        $this->gateways[$gateway->name()] = $gateway;
    }

    public function gateway(string $name): PaymentGateway
    {
        $gateway = $this->gateways[$name] ?? throw new InvalidArgumentException("Moyen de paiement inconnu : {$name}");
        if (! $gateway->available()) {
            throw new InvalidArgumentException("Moyen de paiement indisponible : {$name}");
        }

        return $gateway;
    }

    /** @return list<string> */
    public function available(): array
    {
        return array_values(array_keys(array_filter($this->gateways, fn (PaymentGateway $g) => $g->available())));
    }
}
