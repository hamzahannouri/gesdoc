<?php

namespace App\Console\Commands;

use App\Services\Saas\SubscriptionService;
use Illuminate\Console\Command;

/** RG-SP-01, RG-SP-02, RG-COM-04: trial ends, renewals, read-only and suspension, monthly SMS. */
class SubscriptionsCommand extends Command
{
    protected $signature = 'gesdoc:subscriptions';

    protected $description = 'Fait avancer le cycle de vie des abonnements (essais, renouvellements, lecture seule, suspension, SMS inclus)';

    public function handle(SubscriptionService $service): int
    {
        $count = $service->runLifecycle();
        $this->info(collect($count)->map(fn ($n, $k) => "{$k}: {$n}")->implode(', '));

        return self::SUCCESS;
    }
}
