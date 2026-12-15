<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Prescription;
use App\Models\PrescriptionLine;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class VerificationTest extends TestCase
{
    use Builds, RefreshDatabase;

    private function issuedPrescription(): array
    {
        $cabinet = $this->makeCabinet('Cabinet Vérif');
        $doctor = $this->member('titulaire', $cabinet);
        $patient = $this->patient($cabinet, ['last_name' => 'BENNANI', 'first_name' => 'Salma', 'birth_date' => '1990-05-02']);
        $prescription = $this->inCabinet($cabinet, function () use ($patient, $doctor) {
            $p = Prescription::create(['patient_id' => $patient->id, 'doctor_id' => $doctor->id]);
            PrescriptionLine::create(['prescription_id' => $p->id, 'label' => 'Metformine 850 mg', 'dose' => '1 comprimé']);

            return $p;
        });
        $this->actingAs($doctor)->post("/prescriptions/{$prescription->id}/issue")->assertRedirect();

        return [$cabinet, $doctor, $this->inCabinet($cabinet, fn () => $prescription->fresh())];
    }

    public function test_issued_prescription_prints_a_qr_code_that_leads_to_the_public_check(): void
    {
        [, $doctor, $prescription] = $this->issuedPrescription();

        $this->assertMatchesRegularExpression('/^[A-Za-z0-9]{32}$/', $prescription->verify_token);
        $this->actingAs($doctor)->get("/prescriptions/{$prescription->id}/print")
            ->assertOk()->assertSee('<svg', false)->assertSee('Pour vérifier ce document');

        auth()->logout();
        $this->get("/verifier/{$prescription->verify_token}")
            ->assertOk()
            ->assertSee('Document authentique')
            ->assertSee($prescription->number)
            ->assertSee('S. B. · 1990')
            ->assertDontSee('Metformine')
            ->assertDontSee('Salma')
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow');
    }

    public function test_cancelled_prescription_shows_its_replacement(): void
    {
        [$cabinet, $doctor, $prescription] = $this->issuedPrescription();

        $this->actingAs($doctor)->post("/prescriptions/{$prescription->id}/correct")->assertRedirect();
        $copy = $this->inCabinet($cabinet, fn () => Prescription::where('replaces_id', $prescription->id)->first());
        $this->actingAs($doctor)->post("/prescriptions/{$copy->id}/issue")->assertRedirect();
        $copy = $this->inCabinet($cabinet, fn () => $copy->fresh());

        auth()->logout();
        $this->get("/verifier/{$prescription->verify_token}")->assertOk()
            ->assertSee('Ce document a été annulé')->assertSee($copy->number);
    }

    public function test_unknown_or_malformed_token_is_not_found(): void
    {
        $this->get('/verifier/'.str_repeat('a', 32))->assertNotFound();
        $this->get('/verifier/abc')->assertNotFound();
    }

    public function test_a_member_of_another_cabinet_can_still_check_the_document(): void
    {
        [, , $prescription] = $this->issuedPrescription();
        $other = $this->member('titulaire');

        $this->actingAs($other)->get("/verifier/{$prescription->verify_token}")->assertOk()->assertSee($prescription->number);
    }
}
