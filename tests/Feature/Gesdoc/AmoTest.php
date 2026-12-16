<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Cabinet;
use App\Models\CabinetConvention;
use App\Models\Consultation;
use App\Models\InsuranceOrganism;
use App\Models\Invoice;
use App\Models\Patient;
use App\Models\PerformedAct;
use App\Models\PriorAuthorization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Section 4.8: organisms, tiers payant, care sheet, prior authorizations, platform console. */
class AmoTest extends TestCase
{
    use Builds, RefreshDatabase;

    private function organism(string $code): InsuranceOrganism
    {
        return InsuranceOrganism::query()->where('code', $code)->firstOrFail();
    }

    public function test_patient_coverage_type_picks_the_organism(): void
    {
        $cabinet = $this->makeCabinet();
        $assistant = $this->member('assistante', $cabinet);

        $this->actingAs($assistant)->post('/patients', [
            'last_name' => 'ALAOUI', 'first_name' => 'Sara', 'sex' => 'F', 'coverage_type' => 'cnops', 'coverage_number' => 'C123',
        ])->assertSessionHasNoErrors();
        $patient = $this->inCabinet($cabinet, fn () => Patient::query()->where('last_name', 'ALAOUI')->first());
        $this->assertSame($this->organism('CNOPS')->id, $patient->insurance_organism_id);

        // Choosing an organism sets the coverage type; "none" clears everything.
        $this->actingAs($assistant)->put("/patients/{$patient->id}", [
            'last_name' => 'ALAOUI', 'first_name' => 'Sara', 'sex' => 'F', 'coverage_type' => 'cnops', 'insurance_organism_id' => $this->organism('CNSS')->id,
        ])->assertSessionHasNoErrors();
        $this->assertSame('amo_cnss', $patient->fresh()->coverage_type);

        $this->actingAs($assistant)->put("/patients/{$patient->id}", [
            'last_name' => 'ALAOUI', 'first_name' => 'Sara', 'sex' => 'F', 'coverage_type' => 'none', 'insurance_organism_id' => $this->organism('CNSS')->id, 'coverage_number' => 'X',
        ])->assertSessionHasNoErrors();
        $fresh = $patient->fresh();
        $this->assertNull($fresh->insurance_organism_id);
        $this->assertNull($fresh->coverage_number);
    }

    /** @return array{0: Cabinet, 1: User, 2: User, 3: Patient, 4: PerformedAct} */
    private function billedAct(array $patient = []): array
    {
        $cabinet = $this->makeCabinet();
        $doctor = $this->member('titulaire', $cabinet);
        $assistant = $this->member('assistante', $cabinet);
        $cnss = $this->organism('CNSS');
        $patient = $this->patient($cabinet, $patient + ['coverage_type' => 'amo_cnss', 'insurance_organism_id' => $cnss->id, 'coverage_number' => '123456789']);
        $act = $this->act($cabinet, ['price_cents' => 30000]);

        $this->actingAs($doctor)->post("/patients/{$patient->id}/consultations")->assertRedirect();
        $consultation = $this->inCabinet($cabinet, fn () => Consultation::first());
        $this->actingAs($doctor)->post("/consultations/{$consultation->id}/acts", ['act_id' => $act->id])->assertSessionHasNoErrors();
        $performed = $this->inCabinet($cabinet, fn () => PerformedAct::first());
        $this->actingAs($assistant)->post('/caisse/sessions', ['opening_float_cents' => 0])->assertRedirect();

        return [$cabinet, $doctor, $assistant, $patient, $performed];
    }

    public function test_tiers_payant_needs_an_active_convention_and_a_number(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $performed] = $this->billedAct();

        $this->actingAs($assistant)->post("/caisse/patients/{$patient->id}/invoices", ['act_ids' => [$performed->id], 'third_party' => true])
            ->assertSessionHasErrors('third_party');

        $this->actingAs($doctor)->post('/parametres/conventions', ['insurance_organism_id' => $this->organism('CNSS')->id, 'rate' => 70, 'active' => true])
            ->assertSessionHasNoErrors();
        $patient->update(['coverage_number' => null]);
        $this->actingAs($assistant)->post("/caisse/patients/{$patient->id}/invoices", ['act_ids' => [$performed->id], 'third_party' => true])
            ->assertSessionHasErrors('third_party');
    }

    public function test_tiers_payant_splits_the_invoice_and_follows_the_claim(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $performed] = $this->billedAct();
        $this->actingAs($doctor)->post('/parametres/conventions', ['insurance_organism_id' => $this->organism('CNSS')->id, 'rate' => 70, 'active' => true])
            ->assertSessionHasNoErrors();

        // 300 MAD, organism 70 % = 210 MAD: the patient can pay 90 MAD at most.
        $this->actingAs($assistant)->post("/caisse/patients/{$patient->id}/invoices", [
            'act_ids' => [$performed->id], 'third_party' => true, 'payments' => [['amount_cents' => 10000, 'method' => 'cash']],
        ])->assertSessionHasErrors('payments');
        $this->actingAs($assistant)->post("/caisse/patients/{$patient->id}/invoices", [
            'act_ids' => [$performed->id], 'third_party' => true, 'payments' => [['amount_cents' => 9000, 'method' => 'cash']],
        ])->assertSessionHasNoErrors();

        $invoice = $this->inCabinet($cabinet, fn () => Invoice::first());
        $this->assertSame(21000, (int) $invoice->organism_share_cents);
        $this->assertSame('to_send', $invoice->claim_status);
        $this->assertSame('paid', $invoice->status);

        $this->actingAs($assistant)->post("/factures/{$invoice->id}/organisme", ['action' => 'paid', 'date' => '2026-12-20', 'amount_cents' => 50000])
            ->assertSessionHasErrors('amount_cents');
        $this->actingAs($assistant)->post("/factures/{$invoice->id}/organisme", ['action' => 'sent', 'date' => '2026-12-15', 'reference' => 'BRD-1'])
            ->assertSessionHasNoErrors();
        $this->actingAs($assistant)->post("/factures/{$invoice->id}/organisme", ['action' => 'sent', 'date' => '2026-12-16'])
            ->assertSessionHasErrors('action');
        $this->actingAs($assistant)->post("/factures/{$invoice->id}/organisme", ['action' => 'paid', 'date' => '2026-12-30'])
            ->assertSessionHasNoErrors();

        $invoice->refresh();
        $this->assertSame('paid', $invoice->claim_status);
        $this->assertSame(21000, (int) $invoice->organism_paid_cents);
        $this->assertSame('BRD-1', $invoice->claim_reference);

        $this->actingAs($assistant)->get('/factures?tiers=paid')->assertOk()
            ->assertInertia(fn ($page) => $page->where('invoices.data.0.claim_status', 'paid'));
    }

    public function test_a_rejected_claim_puts_the_whole_amount_back_on_the_patient(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $performed] = $this->billedAct();
        $this->actingAs($doctor)->post('/parametres/conventions', ['insurance_organism_id' => $this->organism('CNSS')->id, 'rate' => 70, 'active' => true]);
        $this->actingAs($assistant)->post("/caisse/patients/{$patient->id}/invoices", [
            'act_ids' => [$performed->id], 'third_party' => true, 'payments' => [['amount_cents' => 9000, 'method' => 'cash']],
        ])->assertSessionHasNoErrors();
        $invoice = $this->inCabinet($cabinet, fn () => Invoice::first());

        $this->actingAs($assistant)->post("/factures/{$invoice->id}/organisme", ['action' => 'rejected', 'date' => '2026-12-20', 'note' => 'Dossier incomplet'])
            ->assertSessionHasNoErrors();
        $invoice->refresh();
        $this->assertSame('rejected', $invoice->claim_status);
        $this->assertSame(0, (int) $invoice->organism_share_cents);
        $this->assertSame('partial', $invoice->status);
    }

    public function test_prior_authorizations_follow_up(): void
    {
        $cabinet = $this->makeCabinet();
        $assistant = $this->member('assistante', $cabinet);
        $patient = $this->patient($cabinet, ['coverage_type' => 'cnops', 'insurance_organism_id' => $this->organism('CNOPS')->id]);

        $this->actingAs($assistant)->post('/accords-prealables', [
            'patient_id' => $patient->id, 'subject' => 'IRM du genou', 'requested_on' => '2026-12-01',
        ])->assertSessionHasNoErrors();
        $auth = $this->inCabinet($cabinet, fn () => PriorAuthorization::first());
        $this->assertSame('pending', $auth->status);
        $this->assertSame($this->organism('CNOPS')->id, $auth->insurance_organism_id);

        $this->assertTrue($auth->needsFollowUp(15, Carbon::parse('2026-12-20')));
        $this->assertFalse($auth->needsFollowUp(15, Carbon::parse('2026-12-10')));

        $this->actingAs($assistant)->post("/accords-prealables/{$auth->id}", ['action' => 'follow_up', 'date' => '2026-12-18'])->assertSessionHasNoErrors();
        $this->assertFalse($auth->fresh()->needsFollowUp(15, Carbon::parse('2026-12-20')));

        $this->actingAs($assistant)->post("/accords-prealables/{$auth->id}", ['action' => 'approved', 'date' => '2026-12-22', 'reference' => 'ACC-77'])->assertSessionHasNoErrors();
        $auth->refresh();
        $this->assertSame('approved', $auth->status);
        $this->assertSame('ACC-77', $auth->reference);

        $this->actingAs($assistant)->get('/accords-prealables?statut=approved')->assertOk()
            ->assertInertia(fn ($page) => $page->component('amo/prior-authorizations')->where('items.data.0.reference', 'ACC-77'));

        // Another cabinet sees nothing.
        $other = $this->member('assistante', $this->makeCabinet());
        $this->actingAs($other)->post("/accords-prealables/{$auth->id}", ['action' => 'cancelled'])->assertNotFound();
    }

    public function test_care_sheet_shows_the_acts_but_no_diagnosis(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $performed] = $this->billedAct();
        $consultation = $this->inCabinet($cabinet, fn () => Consultation::first());
        $consultation->update(['diagnosis' => 'Diagnostic secret']);

        $this->actingAs($doctor)->get("/consultations/{$consultation->id}/feuille-de-soins")->assertOk()
            ->assertSee('123456789')->assertSee('Consultation')->assertDontSee('Diagnostic secret');
    }

    public function test_only_the_platform_admin_reaches_the_console(): void
    {
        $doctor = $this->member('titulaire');
        $this->actingAs($doctor)->get('/plateforme/organismes')->assertForbidden();
        $this->actingAs($doctor)->post('/plateforme/organismes', ['code' => 'X', 'name' => 'X', 'kind' => 'mutuelle'])->assertForbidden();

        $admin = User::factory()->create();
        $admin->forceFill(['is_super_admin' => true])->save();
        $this->actingAs($admin)->get('/plateforme/organismes')->assertOk()->assertInertia(fn ($page) => $page->component('console/organisms'));
        $this->actingAs($admin)->post('/plateforme/organismes', ['code' => 'MGPAP', 'name' => 'MGPAP', 'kind' => 'mutuelle', 'default_rate' => 80, 'active' => true])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseHas('insurance_organisms', ['code' => 'MGPAP', 'default_rate' => 80]);
    }

    public function test_conventions_are_per_cabinet(): void
    {
        $a = $this->makeCabinet();
        $b = $this->makeCabinet();
        $this->actingAs($this->member('titulaire', $a))->post('/parametres/conventions', ['insurance_organism_id' => $this->organism('CNSS')->id, 'rate' => 70, 'active' => true])
            ->assertSessionHasNoErrors();

        $this->assertNotNull($this->inCabinet($a, fn () => CabinetConvention::activeFor($this->organism('CNSS')->id)));
        $this->assertNull($this->inCabinet($b, fn () => CabinetConvention::activeFor($this->organism('CNSS')->id)));
    }
}
