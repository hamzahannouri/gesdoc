<?php

namespace App\Http\Controllers;

use App\Services\Audit;
use App\Services\Stats\StatsService;
use App\Support\CurrentCabinet;
use App\Support\SimpleXlsx;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** Section 4.11: statistics by period, doctor and act (ST-02), exports (ST-03), patients seen (ST-04). */
class StatsController extends Controller
{
    public const METHODS = ['cash' => 'Espèces', 'card' => 'Carte bancaire', 'cheque' => 'Chèque', 'transfer' => 'Virement'];

    public function __construct(private CurrentCabinet $current, private StatsService $stats) {}

    public function index(Request $request)
    {
        [$filters, $doctors] = $this->filters($request);

        return Inertia::render('stats/index', [
            'filters' => $filters,
            'doctors' => $doctors,
            'report' => $this->stats->report($filters, true, $this->current->can('clinical.read')),
            'ownOnly' => ! $this->current->can('stats.read'),
        ]);
    }

    public function export(Request $request)
    {
        [$filters] = $this->filters($request);
        $r = $this->stats->report($filters, true, $this->current->can('clinical.read'));
        $mad = fn (int $cents) => round($cents / 100, 2);
        Audit::log('stats.export', null, $filters + ['format' => 'xlsx']);

        $xlsx = (new SimpleXlsx)
            ->addSheet(__('Synthèse'), [
                [__('Indicateur'), __('Valeur')],
                [__('Période'), $r['period']['from'].' → '.$r['period']['to']],
                [__('Consultations'), $r['totals']['consultations']],
                [__('Patients vus'), $r['totals']['patients_seen']],
                [__('Nouveaux patients'), $r['totals']['new_patients']],
                [__('Rendez-vous'), $r['totals']['appointments']],
                [__('Absences'), $r['totals']['no_shows']],
                [__('Taux d’absence (%)'), $r['totals']['no_show_rate']],
                [__('Encaissé (MAD)'), $mad($r['totals']['revenue_cents'])],
                [__('Facturé (MAD)'), $mad($r['totals']['invoiced_cents'])],
                [__('Part des organismes (MAD)'), $mad($r['totals']['organism_share_cents'])],
                ...collect($r['byMethod'])->map(fn ($v, $m) => [__('Encaissé').' · '.__(self::METHODS[$m] ?? $m), $mad($v)])->values()->all(),
            ])
            ->addSheet(__('Par médecin'), [
                [__('Médecin'), __('Consultations'), __('Nouveaux patients'), __('Absences'), __('Encaissé (MAD)')],
                ...collect($r['byDoctor'])->map(fn ($d) => [$d['name'], $d['consultations'], $d['new_patients'], $d['no_shows'], $mad($d['revenue_cents'])])->all(),
            ])
            ->addSheet(__('Par acte'), [
                [__('Code'), __('Acte'), __('Nombre'), __('Total (MAD)')],
                ...collect($r['byAct'])->map(fn ($a) => [$a['code'], $a['label'], $a['count'], $mad($a['total_cents'])])->all(),
            ])
            ->addSheet(__('Évolution'), [
                [__('Période'), __('Consultations'), __('Encaissé (MAD)')],
                ...collect($r['series'])->map(fn ($s) => [$s['bucket'], $s['consultations'], $mad($s['revenue_cents'])])->all(),
            ]);
        if (isset($r['diagnoses'])) {
            $xlsx->addSheet(__('Patientèle'), [
                [__('Tranche d’âge'), __('Femmes'), __('Hommes')],
                ...collect($r['demographics']['bands'])->map(fn ($b) => [$b['band'], $b['F'], $b['M']])->all(),
                [],
                [__('Code CIM-10'), __('Consultations')],
                ...collect($r['diagnoses']['top'])->map(fn ($d) => [$d['code'], $d['count']])->all(),
            ]);
        }

        $name = 'statistiques-'.$r['period']['from'].'-'.$r['period']['to'].'.xlsx';

        return response($xlsx->toString(), 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="'.$name.'"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /** ST-03: printable page, saved as PDF from the browser's print dialog. */
    public function print(Request $request)
    {
        [$filters, $doctors] = $this->filters($request);
        Audit::log('stats.export', null, $filters + ['format' => 'pdf']);

        return view('print.stats', [
            'cabinet' => $this->current->cabinet(),
            'report' => $this->stats->report($filters, true, $this->current->can('clinical.read')),
            'doctorName' => $filters['doctor_id'] ? collect($doctors)->firstWhere('id', $filters['doctor_id'])['name'] ?? null : null,
            'methods' => self::METHODS,
            'locale' => app()->getLocale(),
        ]);
    }

    /** RG-ST-01: a collaborating doctor sees only his own figures. @return array{0: array, 1: list<array>} */
    private function filters(Request $request): array
    {
        abort_unless($this->current->can('stats.read') || $this->current->can('stats.read_own'), 403);
        $tz = $this->current->cabinet()->timezone;
        $data = $request->validate([
            'du' => ['nullable', 'date_format:Y-m-d'],
            'au' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:du'],
            'medecin' => ['nullable', 'integer'],
        ]);
        $today = CarbonImmutable::now($tz);
        $from = $data['du'] ?? $today->startOfMonth()->toDateString();
        $to = $data['au'] ?? $today->toDateString();
        if (CarbonImmutable::parse($from)->diffInDays(CarbonImmutable::parse($to)) > 731) {
            abort(422, __('La période ne peut pas dépasser deux ans.'));
        }

        $doctors = $this->current->cabinet()->doctors()->get()->map(fn ($d) => ['id' => $d->id, 'name' => $d->displayName()])->all();
        $doctorId = $this->current->can('stats.read') ? ($data['medecin'] ?? null) : auth()->id();
        if ($doctorId && ! collect($doctors)->contains('id', $doctorId)) {
            $doctorId = null;
        }

        return [['from' => $from, 'to' => $to, 'doctor_id' => $doctorId], $doctors];
    }
}
