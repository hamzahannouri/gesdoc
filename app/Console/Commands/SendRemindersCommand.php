<?php

namespace App\Console\Commands;

use App\Services\Reminders\ReminderService;
use Illuminate\Console\Command;

/** RA-01 / RA-05: sends the reminders that are due. Scheduled every 5 minutes. */
class SendRemindersCommand extends Command
{
    protected $signature = 'gesdoc:send-reminders';

    protected $description = 'Envoie les rappels de rendez-vous et de suivi qui sont dus';

    public function handle(ReminderService $reminders): int
    {
        $result = $reminders->run();
        $this->info("{$result['sent']} rappels envoyés, {$result['failed']} en échec.");

        return self::SUCCESS;
    }
}
