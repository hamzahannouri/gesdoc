<?php

namespace App\Console\Commands;

use App\Models\Cabinet;
use App\Services\Reminders\ReminderService;
use App\Support\CurrentCabinet;
use Illuminate\Console\Command;

/** RG-RA-04: adds SMS credits to a cabinet (until the SaaS console handles purchases). */
class SmsCreditsCommand extends Command
{
    protected $signature = 'gesdoc:sms-credits {cabinet : id du cabinet} {amount : nombre de SMS à ajouter} {--reason=Recharge}';

    protected $description = 'Ajoute des crédits SMS à un cabinet';

    public function handle(ReminderService $reminders, CurrentCabinet $current): int
    {
        $cabinet = Cabinet::query()->findOrFail($this->argument('cabinet'));
        $amount = (int) $this->argument('amount');
        if ($amount <= 0) {
            $this->error('Le nombre doit être positif.');

            return self::FAILURE;
        }
        $balance = $current->runAs($cabinet, fn () => $reminders->addCredits($amount, (string) $this->option('reason')));
        $this->info("{$cabinet->name} : {$balance} crédits SMS.");

        return self::SUCCESS;
    }
}
