<?php

namespace Tests\Feature\Gesdoc;

use App\Models\CashSession;
use App\Models\Consultation;
use App\Models\Invoice;
use App\Models\PerformedAct;
use App\Services\Audit;
use App\Services\Sequence;
use App\Support\CurrentCabinet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Consultation → acts → note d'honoraires → payment → cash closing. */
class BillingTest extends TestCase
{
    use Builds, RefreshDatabase;

    private function consultationWithAct(): array
    {
        $cabinet = $this->makeCabinet();
        $doctor = $this->member('titulaire', $cabinet);
        $assistant = $this->member('assistante', $cabinet);
        $patient = $this->patient($cabinet);
        $act = $this->act($cabinet, ['min_price_cents' => 20000, 'max_price_cents' => 30000]);

        $this->actingAs($doctor)->post("/patients/{$patient->id}/consultations")->assertRedirect();
        $consultation = $this->inCabinet($cabinet, fn () => Consultation::first());

        return [$cabinet, $doctor, $assistant, $patient, $act, $consultation];
    }

    public function test_full_flow_from_consultation_to_cash_closing(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $act, $consultation] = $this->consultationWithAct();

        $this->actingAs($doctor)->post("/consultations/{$consultation->id}/acts", ['act_id' => $act->id, 'unit_price_cents' => 50000])
            ->assertSessionHasErrors('unit_price_cents');
        $this->actingAs($doctor)->post("/consultations/{$consultation->id}/acts", ['act_id' => $act->id])->assertSessionHasNoErrors();
        $this->actingAs($doctor)->post("/consultations/{$consultation->id}/close")->assertRedirect('/salle-attente');

        $performed = $this->inCabinet($cabinet, fn () => PerformedAct::first());

        // Cash desk closed: payment refused.
        $this->actingAs($assistant)->post("/caisse/patients/{$patient->id}/invoices", [
            'act_ids' => [$performed->id], 'payments' => [['amount_cents' => 25000, 'method' => 'cash']],
        ])->assertSessionHasErrors();

        $this->actingAs($assistant)->post('/caisse/sessions', ['opening_float_cents' => 20000])->assertRedirect();
        $this->actingAs($assistant)->post("/caisse/patients/{$patient->id}/invoices", [
            'act_ids' => [$performed->id], 'payments' => [['amount_cents' => 15000, 'method' => 'cash'], ['amount_cents' => 10000, 'method' => 'card']],
        ])->assertSessionHasNoErrors();

        $invoice = $this->inCabinet($cabinet, fn () => Invoice::first());
        $this->assertSame('paid', $invoice->status);
        $this->assertSame(25000, (int) $invoice->total_cents);
        $this->assertStringStartsWith('NH-'.now()->year.'-', $invoice->number);

        // An act is billed once only.
        $this->actingAs($assistant)->post("/caisse/patients/{$patient->id}/invoices", ['act_ids' => [$performed->id]])->assertSessionHasErrors();

        $session = $this->inCabinet($cabinet, fn () => CashSession::first());
        $this->actingAs($assistant)->post("/caisse/sessions/{$session->id}/close", ['counted_cash_cents' => 34000])
            ->assertSessionHasErrors('difference_reason');
        $this->actingAs($assistant)->post("/caisse/sessions/{$session->id}/close", ['counted_cash_cents' => 35000])->assertSessionHasNoErrors();
        $this->assertNotNull($session->fresh()->closed_at);
        $this->assertSame(35000, (int) $session->fresh()->expected_cash_cents);
    }

    public function test_assistant_discount_above_the_cap_is_refused(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $act, $consultation] = $this->consultationWithAct();
        $this->actingAs($doctor)->post("/consultations/{$consultation->id}/acts", ['act_id' => $act->id])->assertSessionHasNoErrors();
        $performed = $this->inCabinet($cabinet, fn () => PerformedAct::first());

        $this->actingAs($assistant)->post("/caisse/patients/{$patient->id}/invoices", ['act_ids' => [$performed->id], 'discount_cents' => 10000])
            ->assertSessionHasErrors('discount_reason');
        $this->actingAs($assistant)->post("/caisse/patients/{$patient->id}/invoices", ['act_ids' => [$performed->id], 'discount_cents' => 10000, 'discount_reason' => 'Famille'])
            ->assertSessionHasErrors('discount_cents');
        $this->actingAs($doctor)->post("/caisse/patients/{$patient->id}/invoices", ['act_ids' => [$performed->id], 'discount_cents' => 10000, 'discount_reason' => 'Famille'])
            ->assertSessionHasNoErrors();
    }

    public function test_cancelling_an_invoice_creates_a_credit_note_and_frees_the_acts(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $act, $consultation] = $this->consultationWithAct();
        $this->actingAs($doctor)->post("/consultations/{$consultation->id}/acts", ['act_id' => $act->id])->assertSessionHasNoErrors();
        $performed = $this->inCabinet($cabinet, fn () => PerformedAct::first());
        $this->actingAs($doctor)->post("/caisse/patients/{$patient->id}/invoices", ['act_ids' => [$performed->id]])->assertSessionHasNoErrors();
        $invoice = $this->inCabinet($cabinet, fn () => Invoice::first());

        $this->actingAs($doctor)->post("/factures/{$invoice->id}/cancel", ['reason' => 'Erreur de patient'])->assertSessionHasNoErrors();

        $this->assertSame('cancelled', $invoice->fresh()->status);
        $this->assertSame(1, $this->inCabinet($cabinet, fn () => $invoice->creditNotes()->count()));
        $this->assertNull($performed->fresh()->invoice_id);
    }

    public function test_sequences_are_per_cabinet_and_per_year(): void
    {
        $a = $this->makeCabinet('A');
        $b = $this->makeCabinet('B');

        $this->assertSame('NH-'.now()->year.'-000001', Sequence::nextFormatted($a->id, 'invoice', 'NH'));
        $this->assertSame('NH-'.now()->year.'-000002', Sequence::nextFormatted($a->id, 'invoice', 'NH'));
        $this->assertSame('NH-'.now()->year.'-000001', Sequence::nextFormatted($b->id, 'invoice', 'NH'));
    }

    public function test_audit_chain_detects_tampering(): void
    {
        $cabinet = $this->makeCabinet();
        $user = $this->member('titulaire', $cabinet);
        $this->actingAs($user);
        app(CurrentCabinet::class)->set($cabinet);

        Audit::log('test.one', null, ['n' => 1]);
        Audit::log('test.two', null, ['n' => 2]);
        $this->assertNull(Audit::verifyChain($cabinet->id));

        // PostgreSQL: the table is append-only (trigger); a database owner switching it off is what we simulate.
        // MySQL has no such trigger: the hash chain is then the only protection, which is what this test checks.
        $postgres = DB::getDriverName() === 'pgsql';
        if ($postgres) {
            DB::statement('alter table audit_logs disable trigger user');
        }
        DB::table('audit_logs')->where('action', 'test.one')->update(['meta' => json_encode(['n' => 99])]);
        if ($postgres) {
            DB::statement('alter table audit_logs enable trigger user');
        }
        $this->assertNotNull(Audit::verifyChain($cabinet->id));
    }
}
