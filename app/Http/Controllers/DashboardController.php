<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Models\CashSession;
use App\Models\Consultation;
use App\Models\DoctorSchedule;
use App\Models\Patient;
use App\Models\Payment;
use App\Models\PerformedAct;
use App\Services\Stock\StockService;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Inertia\Inertia;

/** E-02: today's dashboard, content depends on the role. */
class DashboardController extends Controller
{
    public function __invoke(CurrentCabinet $current)
    {
        $tz = $current->cabinet()->timezone;
        $dayStart = CarbonImmutable::now($tz)->startOfDay()->utc();
        $dayEnd = $dayStart->addDay();
        $role = $current->role();

        $appointments = Appointment::query()
            ->with(['patient:id,first_name,last_name,file_number,phone', 'doctor:id,name,title', 'type:id,name,color'])
            ->whereBetween('starts_at', [$dayStart, $dayEnd])
            ->when($role?->value === 'collaborateur', fn ($q) => $q->where('doctor_id', auth()->id()))
            ->orderBy('starts_at')
            ->get();

        $byStatus = $appointments->groupBy('status')->map->count();

        $alerts = [];
        if ($current->can('billing.read') || $current->can('billing.write')) {
            $session = CashSession::current();
            if (! $session) {
                $alerts[] = ['type' => 'info', 'message' => 'Aucune session de caisse ouverte.'];
            } elseif ($session->opened_at->lt($dayStart)) {
                $alerts[] = ['type' => 'warning', 'message' => 'La caisse d\'un jour précédent n\'est pas clôturée.'];
            }
            $free = Consultation::query()->where('free_of_charge_alert', true)->where('closed_at', '>=', $dayStart->subDays(7))->count();
            if ($free) {
                $alerts[] = ['type' => 'warning', 'message' => ':count consultation(s) clôturée(s) sans acte facturé à justifier.', 'count' => $free];
            }
        }
        if ($current->can('clinical.read')) {
            $boosters = PerformedAct::query()->whereNotNull('next_booster_on')
                ->whereBetween('next_booster_on', [now()->toDateString(), now()->addDays(7)->toDateString()])->count();
            if ($boosters) {
                $alerts[] = ['type' => 'info', 'message' => ':count rappel(s) de vaccin dans les 7 prochains jours.', 'count' => $boosters];
            }
        }

        if ($current->can('stock.manage')) {
            $stock = app(StockService::class)->alerts();
            if ($stock['out'] + $stock['low']) {
                $alerts[] = ['type' => 'warning', 'message' => ':count article(s) du stock sous le seuil d\'alerte.', 'count' => $stock['out'] + $stock['low'], 'href' => '/stock'];
            }
            if ($stock['expired'] + $stock['expiring']) {
                $alerts[] = ['type' => 'warning', 'message' => ':count lot(s) périmé(s) ou qui périment dans 30 jours.', 'count' => $stock['expired'] + $stock['expiring'], 'href' => '/stock'];
            }
        }

        $cashToday = null;
        // ST-01: a collaborating doctor sees the receipts of his own notes only (RG-ST-01).
        if ($current->can('billing.read') || $current->can('billing.read_own')) {
            $cashToday = Payment::query()->whereBetween('paid_at', [$dayStart, $dayEnd])
                ->when(! $current->can('billing.read'), fn ($q) => $q->whereHas('invoice', fn ($i) => $i->where('doctor_id', auth()->id())))
                ->selectRaw('method, sum(amount_cents) as total')->groupBy('method')->pluck('total', 'method');
        }

        return Inertia::render('dashboard', [
            'appointments' => $appointments->map(fn (Appointment $a) => [
                'id' => $a->id,
                'starts_at' => $a->starts_at->toIso8601String(),
                'status' => $a->status,
                'reason' => $a->reason,
                'patient' => $a->patient?->only(['id', 'full_name', 'file_number', 'phone']),
                'doctor' => $a->doctor?->displayName(),
                'type' => $a->type?->only(['name', 'color']),
            ]),
            'counts' => [
                'total' => $appointments->whereNotIn('status', ['cancelled'])->count(),
                'waiting' => $byStatus['arrived'] ?? 0,
                'in_consultation' => $byStatus['in_consultation'] ?? 0,
                'done' => $byStatus['done'] ?? 0,
                'no_show' => $byStatus['no_show'] ?? 0,
                'to_pay' => $appointments->where('status', 'done')->whereNull('left_at')->count(),
            ],
            'cashToday' => $cashToday,
            'alerts' => $alerts,
            'analytics' => fn () => $this->analytics($current, (int) request()->query('period', 30)),
        ]);
    }

    /**
     * Activity over a period (7, 30 or 90 days) compared with the period before it.
     * Grouped in PHP rather than SQL so it behaves the same on PostgreSQL and MySQL.
     *
     * @return array<string, mixed>
     */
    private function analytics(CurrentCabinet $current, int $period): array
    {
        $period = in_array($period, [7, 30, 90], true) ? $period : 30;
        $tz = $current->cabinet()->timezone;
        // Whole days only: the period ends last night, so today's half-done day never dents the curves.
        $today = CarbonImmutable::now($tz)->startOfDay();
        $end = $today;
        $start = $end->subDays($period);
        $prevStart = $start->subDays($period);
        $ownOnly = $current->role()?->value === 'collaborateur';
        $billing = $current->can('billing.read');

        $days = [];
        for ($d = $start; $d->lt($end); $d = $d->addDay()) {
            $days[$d->toDateString()] = ['date' => $d->toDateString(), 'consultations' => 0, 'no_show' => 0, 'revenue' => 0];
        }

        $appointments = Appointment::query()
            ->with('type:id,name,color')
            ->whereBetween('starts_at', [$prevStart->utc(), $end->utc()])
            ->whereIn('status', ['done', 'no_show', 'planned', 'confirmed', 'arrived', 'in_consultation'])
            ->when($ownOnly, fn ($q) => $q->where('doctor_id', auth()->id()))
            ->get(['id', 'starts_at', 'status', 'appointment_type_id']);

        $totals = ['current' => ['consultations' => 0, 'no_show' => 0, 'booked' => 0], 'previous' => ['consultations' => 0, 'no_show' => 0, 'booked' => 0]];
        $types = [];
        foreach ($appointments as $a) {
            $local = $a->starts_at->setTimezone($tz);
            $bucket = $local->lt($start) ? 'previous' : 'current';
            if ($local->gte($today)) {
                continue; // today and later are still open: they would skew the no-show rate
            }
            $totals[$bucket]['booked']++;
            if ($a->status === 'done') {
                $totals[$bucket]['consultations']++;
            } elseif ($a->status === 'no_show') {
                $totals[$bucket]['no_show']++;
            }
            if ($bucket === 'current') {
                $key = $local->toDateString();
                if ($a->status === 'done') {
                    $days[$key]['consultations']++;
                    $name = $a->type?->name ?? 'Autre';
                    $types[$name] ??= ['name' => $name, 'count' => 0];
                    $types[$name]['count']++;
                } elseif ($a->status === 'no_show') {
                    $days[$key]['no_show']++;
                }
            }
        }

        $revenue = ['current' => 0, 'previous' => 0];
        $methods = array_fill_keys(Payment::METHODS, 0);
        if ($billing) {
            $payments = Payment::query()
                ->where('paid_at', '>=', $prevStart->utc())->where('paid_at', '<', $end->utc())
                ->when($ownOnly, fn ($q) => $q->whereHas('invoice', fn ($i) => $i->where('doctor_id', auth()->id())))
                ->get(['amount_cents', 'method', 'paid_at']);
            foreach ($payments as $p) {
                $local = $p->paid_at->setTimezone($tz);
                $amount = (int) $p->amount_cents;
                if ($local->lt($start)) {
                    $revenue['previous'] += $amount;

                    continue;
                }
                $revenue['current'] += $amount;
                $days[$local->toDateString()]['revenue'] += $amount;
                if (array_key_exists($p->method, $methods)) {
                    $methods[$p->method] += $amount;
                }
            }
        }

        // Days the cabinet is closed (no doctor schedule that weekday) and with no activity are left out of
        // the daily series, so Sundays do not draw false drops to zero.
        $openWeekdays = DoctorSchedule::query()->distinct()->pluck('weekday')->map(fn ($w) => (int) $w)->all();
        $days = array_filter($days, fn (array $d) => $openWeekdays === []
            || in_array(CarbonImmutable::parse($d['date'])->dayOfWeekIso, $openWeekdays, true)
            || $d['consultations'] + $d['no_show'] + $d['revenue'] > 0);

        $newPatients = fn ($from, $to) => Patient::query()->whereBetween('created_at', [$from->utc(), $to->utc()])->count();
        $rate = fn (array $t) => $t['booked'] > 0 ? round(100 * $t['no_show'] / $t['booked'], 1) : 0.0;

        usort($types, fn ($x, $y) => $y['count'] <=> $x['count']);

        return [
            'period' => $period,
            'days' => array_values($days),
            'kpis' => [
                'revenue' => $billing ? ['current' => $revenue['current'], 'previous' => $revenue['previous']] : null,
                'consultations' => ['current' => $totals['current']['consultations'], 'previous' => $totals['previous']['consultations']],
                'new_patients' => ['current' => $newPatients($start, $end), 'previous' => $newPatients($prevStart, $start)],
                'no_show_rate' => ['current' => $rate($totals['current']), 'previous' => $rate($totals['previous'])],
            ],
            'methods' => $billing ? $methods : null,
            'types' => array_slice($types, 0, 6),
        ];
    }
}
