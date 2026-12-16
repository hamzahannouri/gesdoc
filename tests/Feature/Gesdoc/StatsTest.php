<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Appointment;
use App\Models\Cabinet;
use App\Models\CashSession;
use App\Models\Consultation;
use App\Models\Invoice;
use App\Models\Patient;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;
use ZipArchive;

/** Section 4.11: statistics, rights (RG-ST-01) and exports (ST-03). */
class StatsTest extends TestCase
{
    use Builds, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-14 12:00:00');
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function consult(Cabinet $cabinet, Patient $patient, User $doctor, string $at, array $codes = []): Consultation
    {
        return $this->inCabinet($cabinet, fn () => Consultation::create([
            'patient_id' => $patient->id, 'doctor_id' => $doctor->id, 'started_at' => $at, 'status' => 'closed', 'closed_at' => $at, 'icd10_codes' => $codes,
        ]));
    }

    private function paid(Cabinet $cabinet, Patient $patient, User $doctor, User $by, int $cents, string $method, string $at, string $code = 'C'): void
    {
        $this->inCabinet($cabinet, function () use ($patient, $doctor, $by, $cents, $method, $at, $code) {
            $session = CashSession::query()->first() ?? CashSession::create(['opened_by' => $by->id, 'opened_at' => $at]);
            $invoice = Invoice::create([
                'patient_id' => $patient->id, 'doctor_id' => $doctor->id, 'number' => 'NH-'.uniqid(), 'issued_at' => $at,
                'subtotal_cents' => $cents, 'total_cents' => $cents, 'status' => 'paid', 'created_by' => $by->id,
            ]);
            $invoice->lines()->create(['code' => $code, 'label' => $code === 'C' ? 'Consultation' : 'ECG', 'quantity' => 1, 'unit_price_cents' => $cents, 'total_cents' => $cents]);
            Payment::create(['invoice_id' => $invoice->id, 'cash_session_id' => $session->id, 'amount_cents' => $cents, 'method' => $method, 'received_by' => $by->id, 'paid_at' => $at]);
        });
    }

    private function appointment(Cabinet $cabinet, Patient $patient, User $doctor, string $at, string $status): void
    {
        $this->inCabinet($cabinet, fn () => Appointment::create([
            'patient_id' => $patient->id, 'doctor_id' => $doctor->id, 'starts_at' => $at, 'ends_at' => Carbon::parse($at)->addMinutes(20), 'status' => $status,
        ]));
    }

    /** @return array{0: Cabinet, 1: User, 2: User, 3: User, 4: User} */
    private function scenario(): array
    {
        $cabinet = $this->makeCabinet();
        $titulaire = $this->member('titulaire', $cabinet, ['name' => 'Alami']);
        $collab = $this->member('collaborateur', $cabinet, ['name' => 'Bennani']);
        $assistant = $this->member('assistante', $cabinet);
        $admin = $this->member('admin', $cabinet);

        $old = $this->patient($cabinet, ['sex' => 'F', 'birth_date' => '1950-03-01']);
        $kid = $this->patient($cabinet, ['sex' => 'M', 'birth_date' => '2020-06-01']);
        $adult = $this->patient($cabinet, ['sex' => 'M', 'birth_date' => '1990-01-01']);

        $this->consult($cabinet, $old, $titulaire, '2026-10-05 09:00:00', ['I10']);           // before the period: not new in December
        $this->consult($cabinet, $old, $titulaire, '2026-12-02 09:00:00', ['I10', 'E11']);
        $this->consult($cabinet, $kid, $collab, '2026-12-03 10:00:00', ['J06']);
        $this->consult($cabinet, $adult, $titulaire, '2026-12-04 11:00:00', ['i10']);
        $this->consult($cabinet, $adult, $collab, '2026-12-05 11:00:00');

        $this->paid($cabinet, $old, $titulaire, $assistant, 30000, 'cash', '2026-12-02 09:30:00');
        $this->paid($cabinet, $kid, $collab, $assistant, 25000, 'card', '2026-12-03 10:30:00');
        $this->paid($cabinet, $adult, $titulaire, $assistant, 20000, 'cash', '2026-12-04 11:30:00', 'ECG');
        $this->paid($cabinet, $old, $titulaire, $assistant, 99900, 'cash', '2026-11-20 09:30:00'); // outside the period

        $this->appointment($cabinet, $old, $titulaire, '2026-12-02 09:00:00', 'done');
        $this->appointment($cabinet, $kid, $collab, '2026-12-03 10:00:00', 'done');
        $this->appointment($cabinet, $adult, $titulaire, '2026-12-08 10:00:00', 'no_show');
        $this->appointment($cabinet, $adult, $titulaire, '2026-12-09 10:00:00', 'cancelled');
        $this->appointment($cabinet, $kid, $titulaire, '2026-12-20 10:00:00', 'planned');   // future: not in the absence rate

        return [$cabinet, $titulaire, $collab, $assistant, $admin];
    }

    private function report(User $user, array $query = ['du' => '2026-12-01', 'au' => '2026-12-31']): array
    {
        return $this->actingAs($user)->get('/statistiques?'.http_build_query($query))->assertOk()->viewData('page')['props']['report'];
    }

    public function test_titular_sees_activity_money_and_patients_of_the_whole_cabinet(): void
    {
        [, $titulaire, $collab] = $this->scenario();
        $r = $this->report($titulaire);

        $this->assertSame(4, $r['totals']['consultations']);
        $this->assertSame(3, $r['totals']['patients_seen']);
        $this->assertSame(2, $r['totals']['new_patients']);
        $this->assertSame(4, $r['totals']['appointments']);
        $this->assertSame(1, $r['totals']['no_shows']);
        $this->assertEquals(33.3, $r['totals']['no_show_rate']);
        $this->assertSame(75000, $r['totals']['revenue_cents']);
        $this->assertSame(['cash' => 50000, 'card' => 25000], $r['byMethod']);
        $this->assertSame('ECG', collect($r['byAct'])->firstWhere('code', 'ECG')['code']);
        $this->assertSame(55000, collect($r['byAct'])->firstWhere('code', 'C')['total_cents']);

        $byDoctor = collect($r['byDoctor'])->keyBy('id');
        $this->assertSame(50000, $byDoctor[$titulaire->id]['revenue_cents']);
        $this->assertSame(2, $byDoctor[$collab->id]['consultations']);
        $this->assertSame(1, $byDoctor[$collab->id]['new_patients']);

        // ST-04: codes counted once per consultation, case-insensitive.
        $this->assertSame(['code' => 'I10', 'count' => 2], $r['diagnoses']['top'][0]);
        $this->assertSame(1, $r['diagnoses']['without_code']);
        $bands = collect($r['demographics']['bands'])->keyBy('band');
        $this->assertSame(1, $bands['0-14']['M']);
        $this->assertSame(1, $bands['25-44']['M']);
        $this->assertSame(1, $bands['65+']['F']);

        $this->assertSame('day', $r['period']['by']);
        $this->assertSame(['bucket' => '2026-12-02', 'consultations' => 1, 'revenue_cents' => 30000], $r['series'][0]);
        $this->assertSame('month', $this->report($titulaire, ['du' => '2026-01-01', 'au' => '2026-12-31'])['period']['by']);
    }

    public function test_rights_follow_the_matrix(): void
    {
        [, $titulaire, $collab, $assistant, $admin] = $this->scenario();

        // RG-ST-01: the assistant has no statistics.
        $this->actingAs($assistant)->get('/statistiques')->assertForbidden();
        $this->actingAs($assistant)->get('/statistiques/excel')->assertForbidden();

        // The collaborating doctor sees only his own figures, whatever doctor he asks for.
        $r = $this->report($collab, ['du' => '2026-12-01', 'au' => '2026-12-31', 'medecin' => $titulaire->id]);
        $this->assertSame(2, $r['totals']['consultations']);
        $this->assertSame(25000, $r['totals']['revenue_cents']);
        $this->assertCount(1, $r['byDoctor']);

        // The cabinet admin sees money but not diagnoses.
        $r = $this->report($admin);
        $this->assertSame(75000, $r['totals']['revenue_cents']);
        $this->assertArrayNotHasKey('diagnoses', $r);

        // Filter on one doctor.
        $r = $this->report($titulaire, ['du' => '2026-12-01', 'au' => '2026-12-31', 'medecin' => $titulaire->id]);
        $this->assertSame(2, $r['totals']['consultations']);
        $this->assertSame(50000, $r['totals']['revenue_cents']);
    }

    public function test_figures_stay_inside_the_cabinet(): void
    {
        $this->scenario();
        $other = $this->member('titulaire');
        $r = $this->report($other);
        $this->assertSame(0, $r['totals']['consultations']);
        $this->assertSame(0, $r['totals']['revenue_cents']);
        $this->assertSame([], $r['byAct']);
    }

    public function test_exports_excel_and_printable_page(): void
    {
        [, $titulaire] = $this->scenario();
        $query = '?du=2026-12-01&au=2026-12-31';

        $response = $this->actingAs($titulaire)->get('/statistiques/excel'.$query)->assertOk();
        $this->assertStringContainsString('spreadsheetml', $response->headers->get('Content-Type'));
        $path = tempnam(sys_get_temp_dir(), 'x');
        file_put_contents($path, $response->getContent());
        $zip = new ZipArchive;
        $this->assertTrue($zip->open($path) === true);
        $this->assertStringContainsString('<sheet name="Synthèse"', $zip->getFromName('xl/workbook.xml'));
        $this->assertStringContainsString('<v>750</v>', $zip->getFromName('xl/worksheets/sheet1.xml'));
        $this->assertStringContainsString('I10', $zip->getFromName('xl/worksheets/sheet5.xml'));
        $zip->close();
        unlink($path);

        $this->actingAs($titulaire)->get('/statistiques/imprimer'.$query)->assertOk()->assertSee('750,00')->assertSee('I10');
        $this->actingAs($titulaire)->get('/statistiques?du=2026-12-31&au=2026-12-01')->assertSessionHasErrors('au');
    }
}
