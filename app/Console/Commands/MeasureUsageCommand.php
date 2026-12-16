<?php

namespace App\Console\Commands;

use App\Services\UsageMeter;
use Illuminate\Console\Command;

class MeasureUsageCommand extends Command
{
    protected $signature = 'gesdoc:measure-usage';

    protected $description = 'Mesure le volume de données de chaque cabinet (octets et nombres, aucun contenu)';

    public function handle(UsageMeter $meter): int
    {
        $usages = $meter->measureAll();
        $this->info(count($usages).' cabinet(s) mesuré(s).');

        return self::SUCCESS;
    }
}
