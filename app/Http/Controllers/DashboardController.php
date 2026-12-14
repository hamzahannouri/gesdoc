<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Models\CashSession;
use App\Models\Consultation;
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
        // SP-02: a cabinet created online starts with the set-up assistant.
        if ($current->cabinet()->onboarded_at === null && $current->can('settings.write')) {
            return redirect()->route('onboarding.show');
        }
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
        ]);
    }
}
