<?php

namespace App\Services\Saas;

use App\Models\Patient;
use App\Services\Audit;
use App\Services\Sequence;
use App\Support\CurrentCabinet;
use App\Support\SimpleXlsxReader;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Throwable;

/**
 * SP-02 and RG-COM-05: takes over the cabinet's patient list from an Excel or CSV file.
 * Only identity and contact columns are imported; no medical data comes in this way.
 */
class PatientImporter
{
    public const MAX_ROWS = 10000;

    public const FIELDS = ['last_name', 'first_name', 'sex', 'birth_date', 'phone', 'cin', 'email', 'city', 'address', 'profession', 'coverage_number', 'file_number_old'];

    /** Header words that point to a field, compared without accents and in lower case. */
    private const GUESS = [
        'last_name' => ['nom', 'nom de famille', 'last name', 'lastname', 'name', 'الاسم العائلي', 'النسب'],
        'first_name' => ['prenom', 'first name', 'firstname', 'الاسم الشخصي', 'الاسم'],
        'sex' => ['sexe', 'genre', 'civilite', 'sex', 'gender', 'الجنس'],
        'birth_date' => ['date de naissance', 'naissance', 'ne le', 'date naissance', 'ddn', 'birth date', 'birthdate', 'dob', 'تاريخ الازدياد'],
        'phone' => ['telephone', 'tel', 'portable', 'gsm', 'mobile', 'phone', 'الهاتف'],
        'cin' => ['cin', 'cni', 'carte nationale', 'البطاقة الوطنية'],
        'email' => ['email', 'e-mail', 'mail', 'courriel'],
        'city' => ['ville', 'city', 'المدينة'],
        'address' => ['adresse', 'address', 'العنوان'],
        'profession' => ['profession', 'metier', 'المهنة'],
        'coverage_number' => ['immatriculation', 'n immatriculation', 'numero cnss', 'cnss', 'matricule', 'n affiliation'],
        'file_number_old' => ['dossier', 'n dossier', 'numero de dossier', 'ancien numero', 'id'],
    ];

    public function __construct(private CurrentCabinet $current) {}

    /** @return list<list<string>> */
    public function read(string $path, string $extension): array
    {
        $rows = match (strtolower($extension)) {
            'xlsx' => SimpleXlsxReader::read($path, self::MAX_ROWS + 1),
            'csv', 'txt' => $this->readCsv($path),
            default => throw new RuntimeException('Format non pris en charge.'),
        };
        $rows = array_values(array_filter($rows, fn (array $r) => implode('', $r) !== ''));
        if (count($rows) < 2) {
            throw new RuntimeException(__('Le fichier ne contient aucune ligne de patient.'));
        }
        if (count($rows) > self::MAX_ROWS + 1) {
            throw new RuntimeException(__('Le fichier dépasse :n lignes : découpez-le en plusieurs fichiers.', ['n' => self::MAX_ROWS]));
        }

        return $rows;
    }

    /** @return list<list<string>> */
    private function readCsv(string $path): array
    {
        $content = (string) file_get_contents($path);
        $content = preg_replace('/^\xEF\xBB\xBF/', '', $content);
        if (! mb_check_encoding($content, 'UTF-8')) {
            $content = mb_convert_encoding($content, 'UTF-8', 'Windows-1252'); // Excel "CSV" on Windows
        }
        $firstLine = strtok($content, "\n") ?: '';
        $delimiter = collect([';', ',', "\t"])->sortByDesc(fn ($d) => substr_count($firstLine, $d))->first();

        $h = fopen('php://temp', 'r+');
        fwrite($h, $content);
        rewind($h);
        $rows = [];
        while (($row = fgetcsv($h, null, $delimiter, '"', '')) !== false) {
            $rows[] = array_map(fn ($v) => trim((string) $v), $row);
            if (count($rows) > self::MAX_ROWS + 1) {
                break;
            }
        }
        fclose($h);

        return $rows;
    }

    /** @param list<string> $headers @return array<string,int|null> field => column index */
    public function guess(array $headers): array
    {
        $norm = array_map(fn ($h) => $this->normalize($h), $headers);
        $mapping = [];
        foreach (self::GUESS as $field => $words) {
            $mapping[$field] = null;
            foreach ($norm as $i => $h) {
                if (in_array($h, $words, true) && ! in_array($i, $mapping, true)) {
                    $mapping[$field] = $i;
                    break;
                }
            }
        }

        return $mapping;
    }

    private function normalize(string $value): string
    {
        $value = mb_strtolower(trim($value));
        $value = strtr($value, ['é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'à' => 'a', 'â' => 'a', 'î' => 'i', 'ï' => 'i', 'ô' => 'o', 'ù' => 'u', 'û' => 'u', 'ç' => 'c', '°' => '', 'º' => '']);

        return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', $value));
    }

    /**
     * @param  list<list<string>>  $rows  without the header row
     * @param  array<string,int|null>  $mapping
     * @return array{imported:int,duplicates:int,errors:list<array{row:int,message:string}>}
     */
    public function import(array $rows, array $mapping): array
    {
        $report = ['imported' => 0, 'duplicates' => 0, 'errors' => []];
        $cabinetId = $this->current->id();
        $existing = Patient::query()->get(['last_name', 'first_name', 'birth_date', 'phone'])
            ->flatMap(fn (Patient $p) => $this->keys($p->last_name, $p->first_name, $p->birth_date?->toDateString(), $p->phone))
            ->flip()->all();

        foreach (array_chunk($rows, 200, true) as $chunk) {
            DB::transaction(function () use ($chunk, $mapping, $cabinetId, &$report, &$existing) {
                foreach ($chunk as $i => $row) {
                    $line = $i + 2; // the header is line 1
                    $get = fn (string $f) => isset($mapping[$f]) && $mapping[$f] !== null ? trim((string) ($row[$mapping[$f]] ?? '')) : '';
                    try {
                        $data = $this->toPatient($get);
                    } catch (RuntimeException $e) {
                        if (count($report['errors']) < 200) {
                            $report['errors'][] = ['row' => $line, 'message' => $e->getMessage()];
                        }

                        continue;
                    }
                    $keys = $this->keys($data['last_name'], $data['first_name'], $data['birth_date'], $data['phone']);
                    if (array_intersect_key(array_flip($keys), $existing)) {
                        $report['duplicates']++;

                        continue;
                    }
                    $patient = new Patient($data);
                    $patient->file_number = Sequence::nextFormatted($cabinetId, 'patient', '', 5);
                    $patient->save();
                    foreach ($keys as $k) {
                        $existing[$k] = true;
                    }
                    $report['imported']++;
                }
            });
        }
        Audit::log('patient.import', null, ['imported' => $report['imported'], 'duplicates' => $report['duplicates'], 'errors' => count($report['errors'])]);

        return $report;
    }

    /** RG-DP-02: same name and birth date, or same name and phone. @return list<string> */
    private function keys(string $last, string $first, ?string $birth, ?string $phone): array
    {
        $name = mb_strtolower(trim($last)).'|'.mb_strtolower(trim($first));
        $keys = [];
        if ($birth) {
            $keys[] = $name.'|'.$birth;
        }
        if ($phone = Patient::normalizePhone($phone)) {
            $keys[] = $name.'|'.$phone;
        }

        return $keys ?: [$name.'|'];
    }

    /** @return array<string,mixed> */
    private function toPatient(callable $get): array
    {
        $last = mb_substr($get('last_name'), 0, 100);
        $first = mb_substr($get('first_name'), 0, 100);
        if ($last === '' || $first === '') {
            throw new RuntimeException(__('Nom ou prénom manquant'));
        }
        $sex = $this->sex($get('sex'));
        if ($sex === null) {
            throw new RuntimeException(__('Sexe manquant ou illisible'));
        }
        $birth = $this->date($get('birth_date'));
        $phone = $get('phone');
        if ($phone !== '' && ! preg_match('/^[+0-9 ().-]{8,}$/', $phone)) {
            throw new RuntimeException(__('Numéro de téléphone invalide.'));
        }
        $email = $get('email');
        if ($email !== '' && ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $email = '';
        }
        $old = $get('file_number_old');

        return [
            'last_name' => mb_strtoupper($last),
            'first_name' => $first,
            'sex' => $sex,
            'birth_date' => $birth,
            'phone' => $phone !== '' ? Patient::normalizePhone($phone) : null,
            'cin' => mb_substr(mb_strtoupper($get('cin')), 0, 20) ?: null,
            'email' => $email ?: null,
            'city' => mb_substr($get('city'), 0, 100) ?: null,
            'address' => mb_substr($get('address'), 0, 255) ?: null,
            'profession' => mb_substr($get('profession'), 0, 100) ?: null,
            'coverage_type' => 'none',
            'coverage_number' => mb_substr($get('coverage_number'), 0, 50) ?: null,
            'admin_notes' => $old !== '' ? __('Ancien numéro de dossier : :n', ['n' => mb_substr($old, 0, 50)]) : null,
        ];
    }

    private function sex(string $value): ?string
    {
        $v = $this->normalize($value);

        return match (true) {
            in_array($v, ['m', 'h', 'homme', 'masculin', 'male', 'mr', 'monsieur', 'ذكر'], true) => 'M',
            in_array($v, ['f', 'femme', 'feminin', 'female', 'mme', 'mlle', 'madame', 'mademoiselle', 'أنثى', 'انثى'], true) => 'F',
            default => null,
        };
    }

    private function date(string $value): ?string
    {
        if ($value === '') {
            return null;
        }
        try {
            if (is_numeric($value) && (float) $value > 1000 && (float) $value < 80000) {
                $date = CarbonImmutable::create(1899, 12, 30)->addDays((int) $value); // Excel serial
            } elseif (preg_match('#^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$#', $value, $m) && checkdate((int) $m[2], (int) $m[1], (int) $m[3])) {
                $date = CarbonImmutable::create((int) $m[3], (int) $m[2], (int) $m[1]);
            } elseif (preg_match('#^(\d{4})-(\d{2})-(\d{2})#', $value, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
                $date = CarbonImmutable::create((int) $m[1], (int) $m[2], (int) $m[3]);
            } else {
                throw new RuntimeException;
            }
        } catch (Throwable) {
            throw new RuntimeException(__('Date de naissance illisible : :v', ['v' => mb_substr($value, 0, 20)]));
        }
        if (! $date || $date->isFuture() || $date->year < 1900) {
            throw new RuntimeException(__('Date de naissance illisible : :v', ['v' => mb_substr($value, 0, 20)]));
        }

        return $date->toDateString();
    }
}
