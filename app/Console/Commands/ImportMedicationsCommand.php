<?php

namespace App\Console\Commands;

use App\Models\Medication;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Imports the national medication list from a CSV file supplied by the cabinet or the
 * operator (for example the public list of the DMP saved as CSV from Excel).
 * Nothing is downloaded: the file is read from disk. Rows are matched on the official
 * code when present, otherwise on name, dosage, form and presentation, so the command
 * can be run again on each new edition of the list.
 */
class ImportMedicationsCommand extends Command
{
    protected $signature = 'gesdoc:import-medications
        {file : Chemin du fichier CSV}
        {--source=liste officielle : Origine enregistrée sur chaque médicament}
        {--dry-run : Lire et compter sans rien écrire}';

    protected $description = 'Importer la liste des médicaments depuis un fichier CSV';

    /** Accepted header names (normalised) for each field. */
    private const COLUMNS = [
        'code' => ['code', 'code_medicament', 'code_produit', 'id'],
        'name' => ['nom', 'name', 'specialite', 'nom_commercial', 'designation'],
        'dci' => ['dci', 'dci1', 'substance_active', 'principe_actif'],
        'dosage' => ['dosage', 'dosage1'],
        'unit' => ['unite_dosage', 'unite_dosage1', 'unite'],
        'form' => ['forme', 'form', 'forme_galenique'],
        'presentation' => ['presentation', 'conditionnement'],
        'ppv' => ['ppv', 'prix_public', 'prix_public_de_vente', 'prix'],
        'rate' => ['taux_remboursement', 'taux_de_remboursement', 'taux'],
        'generic' => ['princeps_generique', 'type', 'generique'],
    ];

    public function handle(): int
    {
        $path = (string) $this->argument('file');
        if (! is_file($path) || ! is_readable($path)) {
            $this->error("Fichier introuvable : {$path}");

            return self::FAILURE;
        }

        $handle = fopen($path, 'r');
        $first = fgets($handle);
        if ($first === false) {
            $this->error('Fichier vide.');

            return self::FAILURE;
        }
        $delimiter = substr_count($first, ';') >= substr_count($first, ',') ? ';' : ',';
        $map = $this->mapHeader(str_getcsv($this->utf8($first), $delimiter, '"', ''));
        if (! isset($map['name'])) {
            $this->error('Colonne du nom introuvable (attendu : NOM, SPECIALITE ou NAME).');

            return self::FAILURE;
        }

        $stats = ['créés' => 0, 'mis à jour' => 0, 'ignorés' => 0];
        $dry = (bool) $this->option('dry-run');
        $source = (string) $this->option('source');

        DB::transaction(function () use ($handle, $delimiter, $map, &$stats, $dry, $source) {
            while (($raw = fgets($handle)) !== false) {
                $cells = str_getcsv($this->utf8($raw), $delimiter, '"', '');
                $row = $this->row($cells, $map);
                if ($row === null) {
                    $stats['ignorés']++;

                    continue;
                }
                $existing = $this->find($row);
                $stats[$existing ? 'mis à jour' : 'créés']++;
                if ($dry) {
                    continue;
                }
                $existing ? $existing->update($row + ['source' => $source]) : Medication::create($row + ['source' => $source]);
            }
        });
        fclose($handle);

        $this->info(($dry ? 'Simulation : ' : '').collect($stats)->map(fn ($n, $k) => "{$n} {$k}")->implode(', ').'.');

        return self::SUCCESS;
    }

    private function mapHeader(array $header): array
    {
        $map = [];
        foreach ($header as $i => $name) {
            $key = Str::of((string) $name)->trim()->ascii()->lower()->replaceMatches('/[^a-z0-9]+/', '_')->trim('_')->value();
            foreach (self::COLUMNS as $field => $aliases) {
                if (! isset($map[$field]) && in_array($key, $aliases, true)) {
                    $map[$field] = $i;
                }
            }
        }

        return $map;
    }

    private function row(array $cells, array $map): ?array
    {
        $get = fn (string $f) => isset($map[$f]) ? (trim((string) ($cells[$map[$f]] ?? '')) ?: null) : null;
        $name = $get('name');
        if ($name === null) {
            return null;
        }
        $dosage = trim(($get('dosage') ?? '').' '.($get('unit') ?? '')) ?: null;
        $ppv = $get('ppv');
        $rate = $get('rate');
        $generic = $get('generic');

        return [
            'code' => $get('code'),
            'name' => Str::limit($name, 250, ''),
            'dci' => $get('dci'),
            'dosage' => $dosage,
            'form' => $get('form'),
            'presentation' => $get('presentation'),
            'ppv_cents' => $ppv !== null && is_numeric($n = str_replace([' ', "\u{a0}", ','], ['', '', '.'], $ppv)) ? (int) round(((float) $n) * 100) : null,
            'reimbursement_rate' => $rate !== null && is_numeric($r = rtrim(str_replace(',', '.', $rate), '% ')) ? (int) min(100, max(0, round((float) $r))) : null,
            'is_generic' => $generic === null ? null : (str_starts_with(Str::lower(Str::ascii($generic)), 'g') ? true : (str_starts_with(Str::lower($generic), 'p') ? false : null)),
        ];
    }

    private function find(array $row): ?Medication
    {
        if ($row['code'] !== null) {
            return Medication::query()->where('code', $row['code'])->first();
        }

        return Medication::query()->whereNull('code')
            ->where('name', $row['name'])
            ->where(fn ($q) => $row['dosage'] === null ? $q->whereNull('dosage') : $q->where('dosage', $row['dosage']))
            ->where(fn ($q) => $row['form'] === null ? $q->whereNull('form') : $q->where('form', $row['form']))
            ->where(fn ($q) => $row['presentation'] === null ? $q->whereNull('presentation') : $q->where('presentation', $row['presentation']))
            ->first();
    }

    /** Excel on Windows often saves CSV in Windows-1252. */
    private function utf8(string $line): string
    {
        $line = preg_replace('/^\xEF\xBB\xBF/', '', $line);

        return mb_check_encoding($line, 'UTF-8') ? $line : mb_convert_encoding($line, 'UTF-8', 'Windows-1252');
    }
}
