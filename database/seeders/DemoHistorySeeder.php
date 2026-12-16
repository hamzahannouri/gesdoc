<?php

namespace Database\Seeders;

use App\Models\Act;
use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\Cabinet;
use App\Models\CashSession;
use App\Models\Consultation;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Membership;
use App\Models\Patient;
use App\Models\Payment;
use App\Models\PerformedAct;
use App\Services\Sequence;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * 180 days of fictional activity for the demo cabinet, so the dashboard charts have data:
 * extra patients, past appointments (done / no-show / cancelled), closed consultations,
 * billed acts, paid invoices in a daily cash session, and monthly expenses.
 *
 * Idempotent: does nothing if the history is already there. Deterministic (fixed seed).
 *   php artisan db:seed --class=DemoHistorySeeder --force
 */
class DemoHistorySeeder extends Seeder
{
    private const DAYS = 180;

    public function run(): void
    {
        $cabinet = Cabinet::query()->where('name', 'Cabinet Dr Alami')->first();
        if (! $cabinet) {
            $this->command?->warn('Cabinet de démonstration introuvable : rien à faire.');

            return;
        }

        $members = Membership::query()->withoutGlobalScopes()->where('cabinet_id', $cabinet->id)->with('user')->get()->keyBy('role');
        app(CurrentCabinet::class)->runAs($cabinet, function () use ($cabinet, $members) {
            if (Appointment::query()->where('reason', 'like', '[démo]%')->exists()) {
                $this->command?->info('Historique de démonstration déjà présent.');

                return;
            }
            DB::transaction(fn () => $this->generate($cabinet, $members));
        }, $members['titulaire']);
    }

    private function generate(Cabinet $cabinet, $members): void
    {
        mt_srand(20261215);
        $tz = $cabinet->timezone;
        $doctors = [$members['titulaire']->user, $members['collaborateur']->user];
        $assistant = $members['assistante']->user;
        $today = CarbonImmutable::now($tz)->startOfDay();

        $types = AppointmentType::query()->get()->keyBy('name');
        $acts = Act::query()->get()->keyBy('code');
        $patients = Patient::query()->get()->all();

        // About 70 more fictional patients, registered over the period (new-patient curve).
        $firsts = ['Youssef', 'Khadija', 'Hamza', 'Imane', 'Anas', 'Sara', 'Othmane', 'Meryem', 'Ilyas', 'Houda', 'Reda', 'Zineb', 'Amine', 'Loubna', 'Hicham', 'Soukaina', 'Badr', 'Ghita', 'Adil', 'Hajar'];
        $lasts = ['ALAOUI', 'BERRADA', 'BENNIS', 'SQALLI', 'LAHLOU', 'KETTANI', 'MERNISSI', 'SEBTI', 'TAHIRI', 'NACIRI', 'AMRANI', 'BOUZIDI', 'CHAMI', 'DOUKKALI', 'EL FASSI'];
        $coverages = ['amo_cnss', 'amo_cnss', 'cnops', 'mutuelle', 'none', 'assurance'];
        for ($i = 0; $i < 70; $i++) {
            $created = $today->subDays(mt_rand(0, self::DAYS - 1))->setTime(mt_rand(9, 17), mt_rand(0, 59));
            $p = new Patient([
                'last_name' => $lasts[mt_rand(0, count($lasts) - 1)],
                'first_name' => $firsts[mt_rand(0, count($firsts) - 1)],
                'sex' => mt_rand(0, 1) ? 'F' : 'M',
                'birth_date' => $today->subYears(mt_rand(3, 82))->subDays(mt_rand(0, 364))->toDateString(),
                'phone' => '+2126'.str_pad((string) mt_rand(10000000, 99999999), 8, '0'),
                'city' => mt_rand(0, 4) ? 'Casablanca' : 'Mohammedia',
                'coverage_type' => $coverages[mt_rand(0, count($coverages) - 1)],
                'consent_data_at' => $created->utc(),
            ]);
            $p->file_number = Sequence::nextFormatted($cabinet->id, 'patient', '', 5);
            $p->created_at = $created->utc();
            $p->updated_at = $created->utc();
            $p->save();
            $patients[] = $p;
        }

        // Expenses: rent, salaries and supplies each month.
        for ($m = 0; $m <= 6; $m++) {
            $month = $today->subMonths($m)->startOfMonth();
            foreach ([['loyer', 'Loyer du cabinet', 800000], ['salaires', 'Salaire assistante', 450000], ['fournitures', 'Consommables médicaux', mt_rand(60000, 140000)]] as [$cat, $label, $cents]) {
                Expense::create(['spent_on' => $month->addDays(mt_rand(0, 4))->toDateString(), 'category' => $cat, 'label' => $label, 'amount_cents' => $cents, 'created_by' => $doctors[0]->id]);
            }
        }

        $plan = [ // type name => [weight, main act code]
            'Consultation' => [45, 'C'],
            'Contrôle' => [30, 'CS'],
            'Première consultation' => [12, 'C'],
            'Vaccination' => [8, 'VAC'],
            'Petite chirurgie' => [5, 'SUT'],
        ];
        $methods = ['cash' => 58, 'card' => 24, 'cheque' => 10, 'transfer' => 8];

        for ($d = self::DAYS; $d >= 1; $d--) {
            $day = $today->subDays($d);
            $weekday = $day->dayOfWeekIso;
            if ($weekday === 7) {
                continue; // closed on Sunday
            }
            // Busier lately (growth), quieter on Saturday morning.
            $base = $weekday === 6 ? 6 : 11 + intdiv(self::DAYS - $d, 30);
            $count = max(3, $base + mt_rand(-3, 3));

            $session = CashSession::create(['opened_by' => $assistant->id, 'opened_at' => $day->setTime(8, 45)->utc(), 'opening_float_cents' => 50000]);
            $cashIn = 0;
            $byMethod = array_fill_keys(array_keys($methods), 0);

            for ($k = 0; $k < $count; $k++) {
                $doctor = $doctors[$k % 3 === 2 ? 1 : 0];
                $typeName = $this->weighted(array_map(fn ($v) => $v[0], $plan));
                $type = $types[$typeName];
                $minutes = 9 * 60 + $k * 20 + ($k >= 10 ? 120 : 0);
                $start = $day->setTime(intdiv($minutes, 60), $minutes % 60);
                $roll = mt_rand(1, 100);
                $status = $roll <= 7 ? 'no_show' : ($roll <= 11 ? 'cancelled' : 'done');
                $patient = $patients[mt_rand(0, count($patients) - 1)];

                $appointment = Appointment::create([
                    'doctor_id' => $doctor->id, 'patient_id' => $patient->id, 'appointment_type_id' => $type->id,
                    'starts_at' => $start->utc(), 'ends_at' => $start->addMinutes($type->duration_minutes)->utc(),
                    'status' => $status, 'reason' => '[démo] '.$typeName, 'source' => mt_rand(0, 2) ? 'phone' : 'reception',
                    'created_by' => $assistant->id,
                    'arrived_at' => $status === 'done' ? $start->subMinutes(mt_rand(5, 25))->utc() : null,
                    'left_at' => $status === 'done' ? $start->addMinutes($type->duration_minutes + 10)->utc() : null,
                ]);
                if ($status !== 'done') {
                    continue;
                }

                $consultation = Consultation::create([
                    'appointment_id' => $appointment->id, 'patient_id' => $patient->id, 'doctor_id' => $doctor->id, 'status' => 'closed',
                    'reason' => $typeName, 'started_at' => $start->utc(), 'closed_at' => $start->addMinutes($type->duration_minutes)->utc(),
                ]);
                $codes = [$plan[$typeName][1]];
                if (mt_rand(1, 100) <= 15) {
                    $codes[] = ['GLY', 'ECG', 'INJ'][mt_rand(0, 2)];
                }
                $lines = [];
                foreach ($codes as $code) {
                    $act = $acts[$code];
                    $lines[] = PerformedAct::create([
                        'consultation_id' => $consultation->id, 'patient_id' => $patient->id, 'doctor_id' => $doctor->id, 'act_id' => $act->id,
                        'code' => $act->code, 'label' => $act->label, 'kind' => $act->kind, 'quantity' => 1,
                        'unit_price_cents' => $act->price_cents, 'performed_at' => $start->addMinutes(5)->utc(),
                    ]);
                }
                $total = array_sum(array_map(fn ($l) => $l->unit_price_cents * $l->quantity, $lines));
                $paidAt = $start->addMinutes($type->duration_minutes + 5)->utc();
                $invoice = Invoice::create([
                    'patient_id' => $patient->id, 'doctor_id' => $doctor->id,
                    'number' => Sequence::nextFormatted($cabinet->id, 'invoice', 'NH'),
                    'issued_at' => $paidAt, 'subtotal_cents' => $total, 'total_cents' => $total,
                    'status' => 'paid', 'created_by' => $assistant->id,
                ]);
                foreach ($lines as $l) {
                    $invoice->lines()->create([
                        'performed_act_id' => $l->id, 'code' => $l->code, 'label' => $l->label, 'quantity' => 1,
                        'unit_price_cents' => $l->unit_price_cents, 'total_cents' => $l->unit_price_cents,
                    ]);
                    $l->update(['invoice_id' => $invoice->id]);
                }
                $method = $this->weighted($methods);
                Payment::create([
                    'invoice_id' => $invoice->id, 'cash_session_id' => $session->id, 'amount_cents' => $total,
                    'method' => $method, 'received_by' => $assistant->id, 'paid_at' => $paidAt,
                ]);
                $byMethod[$method] += $total;
                if ($method === 'cash') {
                    $cashIn += $total;
                }
            }

            $expected = 50000 + $cashIn;
            $session->update([
                'closed_by' => $assistant->id, 'closed_at' => $day->setTime(19, 0)->utc(),
                'expected_cash_cents' => $expected, 'counted_cash_cents' => $expected, 'difference_cents' => 0,
                'totals' => $byMethod,
            ]);
        }
    }

    /** @param  array<string, int>  $weights */
    private function weighted(array $weights): string
    {
        $r = mt_rand(1, array_sum($weights));
        foreach ($weights as $key => $w) {
            if (($r -= $w) <= 0) {
                return (string) $key;
            }
        }

        return (string) array_key_first($weights);
    }
}
