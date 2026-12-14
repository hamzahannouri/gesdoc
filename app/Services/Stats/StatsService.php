<?php

namespace App\Services\Stats;

use App\Models\Appointment;
use App\Models\Consultation;
use App\Models\Invoice;
use App\Models\Patient;
use App\Models\Payment;
use App\Models\User;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Section 4.11: activity of the cabinet over a period (ST-02), patients seen (ST-04).
 * Money figures are returned only when $financial is true (RG-ST-01).
 */
class StatsService
{
    public const AGE_BANDS = [[0, 14], [15, 24], [25, 44], [45, 64], [65, 200]];

    public function __construct(private CurrentCabinet $current) {}

    /**
     * @param  array{from: string, to: string, doctor_id: ?int}  $filters  dates as Y-m-d in the cabinet's time zone
     */
    public function report(array $filters, bool $financial, bool $clinical): array
    {
        $tz = $this->current->cabinet()->timezone;
        $from = CarbonImmutable::parse($filters['from'], $tz)->startOfDay();
        $to = CarbonImmutable::parse($filters['to'], $tz)->startOfDay()->addDay();
        [$start, $end] = [$from->utc(), $to->utc()];
        $doctorId = $filters['doctor_id'] ?? null;
        $byDay = $from->diffInDays($to) <= 62;
        $bucket = fn ($date) => CarbonImmutable::parse($date)->setTimezone($tz)->format($byDay ? 'Y-m-d' : 'Y-m');

        $consultations = Consultation::query()->whereBetween('started_at', [$start, $end])
            ->when($doctorId, fn ($q) => $q->where('doctor_id', $doctorId))
            ->get(['id', 'patient_id', 'doctor_id', 'started_at', 'icd10_codes']);

        // A new patient is one whose first consultation in the cabinet falls in the period.
        $firsts = Consultation::query()->select('patient_id', DB::raw('min(started_at) as first_at'))->groupBy('patient_id')
            ->havingRaw('min(started_at) >= ? and min(started_at) < ?', [$start, $end])->pluck('first_at', 'patient_id');
        $newPatients = $consultations->filter(fn ($c) => isset($firsts[$c->patient_id]) && CarbonImmutable::parse($firsts[$c->patient_id])->equalTo($c->started_at))
            ->unique('patient_id');

        $appointments = Appointment::query()->whereBetween('starts_at', [$start, $end])->where('status', '!=', 'cancelled')
            ->when($doctorId, fn ($q) => $q->where('doctor_id', $doctorId))
            ->get(['id', 'doctor_id', 'status', 'starts_at']);
        $past = $appointments->filter(fn ($a) => $a->starts_at->isPast());
        $noShows = $appointments->where('status', 'no_show');

        $doctors = $this->current->cabinet()->doctors()->get()->keyBy('id');
        $series = [];
        foreach ($consultations as $c) {
            $series[$bucket($c->started_at)]['consultations'] = ($series[$bucket($c->started_at)]['consultations'] ?? 0) + 1;
        }

        $report = [
            'period' => ['from' => $from->toDateString(), 'to' => $to->subDay()->toDateString(), 'by' => $byDay ? 'day' : 'month'],
            'totals' => [
                'consultations' => $consultations->count(),
                'patients_seen' => $consultations->unique('patient_id')->count(),
                'new_patients' => $newPatients->count(),
                'appointments' => $appointments->count(),
                'no_shows' => $noShows->count(),
                'no_show_rate' => $past->count() ? round($noShows->count() * 100 / $past->count(), 1) : null,
            ],
            'byDoctor' => $doctors->when($doctorId, fn ($d) => $d->only([$doctorId]))->map(fn (User $d) => [
                'id' => $d->id,
                'name' => $d->displayName(),
                'consultations' => $consultations->where('doctor_id', $d->id)->count(),
                'new_patients' => $newPatients->where('doctor_id', $d->id)->count(),
                'no_shows' => $noShows->where('doctor_id', $d->id)->count(),
            ])->values()->all(),
        ];

        if ($financial) {
            $payments = Payment::query()->whereBetween('paid_at', [$start, $end])
                ->when($doctorId, fn ($q) => $q->whereHas('invoice', fn ($i) => $i->where('doctor_id', $doctorId)))
                ->with('invoice:id,doctor_id')->get(['id', 'invoice_id', 'amount_cents', 'method', 'paid_at']);
            foreach ($payments as $p) {
                $series[$bucket($p->paid_at)]['revenue_cents'] = ($series[$bucket($p->paid_at)]['revenue_cents'] ?? 0) + $p->amount_cents;
            }
            $report['totals']['revenue_cents'] = (int) $payments->sum('amount_cents');
            $report['byMethod'] = $payments->groupBy('method')->map(fn ($g) => (int) $g->sum('amount_cents'))->all();
            $invoices = Invoice::query()->whereBetween('issued_at', [$start, $end])->where('status', '!=', 'cancelled')
                ->when($doctorId, fn ($q) => $q->where('doctor_id', $doctorId));
            $report['totals']['invoiced_cents'] = (int) (clone $invoices)->sum('total_cents');
            $report['totals']['organism_share_cents'] = (int) (clone $invoices)->sum('organism_share_cents');
            $report['byAct'] = DB::table('invoice_lines')->joinSub($invoices->select('id'), 'inv', 'inv.id', '=', 'invoice_lines.invoice_id')
                ->selectRaw("coalesce(code, '') as code, label, sum(quantity) as count, sum(total_cents) as total_cents")
                ->groupBy('code', 'label')->orderByDesc('total_cents')->limit(30)->get()
                ->map(fn ($r) => ['code' => $r->code, 'label' => $r->label, 'count' => (int) $r->count, 'total_cents' => (int) $r->total_cents])->all();
            $report['byDoctor'] = collect($report['byDoctor'])->map(fn ($row) => $row + [
                'revenue_cents' => (int) $payments->filter(fn ($p) => $p->invoice?->doctor_id === $row['id'])->sum('amount_cents'),
            ])->all();
        }

        ksort($series);
        $report['series'] = collect($series)->map(fn ($v, $k) => ['bucket' => $k, 'consultations' => $v['consultations'] ?? 0] + ($financial ? ['revenue_cents' => $v['revenue_cents'] ?? 0] : []))->values()->all();

        if ($clinical) {
            $report['diagnoses'] = $this->diagnoses($consultations);
            $report['demographics'] = $this->demographics($consultations->pluck('patient_id')->unique(), $from);
        }

        return $report;
    }

    /** ST-04: most frequent ICD-10 codes of the period; free-text diagnoses are encrypted and not counted. */
    private function diagnoses(Collection $consultations): array
    {
        $codes = $consultations->flatMap(fn ($c) => collect($c->icd10_codes ?? [])->map(fn ($code) => strtoupper(trim($code)))->unique())->filter();

        return [
            'top' => $codes->countBy()->sortDesc()->take(10)->map(fn ($n, $code) => ['code' => $code, 'count' => $n])->values()->all(),
            'without_code' => $consultations->filter(fn ($c) => empty($c->icd10_codes))->count(),
        ];
    }

    /** ST-04: patients seen, by age band (age at the start of the period) and sex. */
    private function demographics(Collection $patientIds, CarbonImmutable $at): array
    {
        $bands = collect(self::AGE_BANDS)->mapWithKeys(fn ($b) => [$this->bandLabel($b) => ['F' => 0, 'M' => 0]])->all();
        $unknown = 0;
        Patient::query()->whereIn('id', $patientIds)->get(['id', 'sex', 'birth_date'])->each(function (Patient $p) use (&$bands, &$unknown, $at) {
            if (! $p->birth_date) {
                $unknown++;

                return;
            }
            $age = $p->birth_date->diffInYears($at);
            foreach (self::AGE_BANDS as $b) {
                if ($age >= $b[0] && $age <= $b[1]) {
                    $bands[$this->bandLabel($b)][$p->sex === 'M' ? 'M' : 'F']++;
                    break;
                }
            }
        });

        return ['bands' => collect($bands)->map(fn ($v, $k) => ['band' => $k] + $v)->values()->all(), 'unknown_age' => $unknown];
    }

    private function bandLabel(array $b): string
    {
        return $b[1] >= 200 ? "{$b[0]}+" : "{$b[0]}-{$b[1]}";
    }
}
