<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Consultation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Section 3 rights matrix: who may open what. */
class RightsMatrixTest extends TestCase
{
    use Builds, RefreshDatabase;

    public function test_assistant_cannot_read_clinical_notes_or_open_a_consultation(): void
    {
        $cabinet = $this->makeCabinet();
        $doctor = $this->member('titulaire', $cabinet);
        $assistant = $this->member('assistante', $cabinet);
        $patient = $this->patient($cabinet);
        $consultation = $this->inCabinet($cabinet, fn () => Consultation::create(['patient_id' => $patient->id, 'doctor_id' => $doctor->id, 'started_at' => now(), 'status' => 'open', 'diagnosis' => 'SECRET']));

        $this->actingAs($assistant)->get("/consultations/{$consultation->id}")->assertForbidden();
        $this->actingAs($assistant)->post("/patients/{$patient->id}/consultations")->assertForbidden();
        $this->actingAs($assistant)->get("/patients/{$patient->id}")->assertOk()->assertDontSee('SECRET');
        $this->actingAs($assistant)->get('/agenda')->assertOk();
        $this->actingAs($assistant)->get('/caisse')->assertOk();
    }

    public function test_temporary_clinical_access_lets_the_assistant_read(): void
    {
        $cabinet = $this->makeCabinet();
        $doctor = $this->member('titulaire', $cabinet);
        $assistant = $this->member('assistante', $cabinet);
        $assistant->memberships()->first()->update(['clinical_access_until' => now()->addHour()]);
        $patient = $this->patient($cabinet);
        $this->inCabinet($cabinet, fn () => Consultation::create(['patient_id' => $patient->id, 'doctor_id' => $doctor->id, 'started_at' => now(), 'status' => 'closed', 'closed_at' => now(), 'diagnosis' => 'SECRET']));

        $this->actingAs($assistant)->get("/patients/{$patient->id}")->assertOk()->assertSee('SECRET');

        $assistant->memberships()->first()->update(['clinical_access_until' => now()->subMinute()]);
        $this->actingAs($assistant)->get("/patients/{$patient->id}")->assertOk()->assertDontSee('SECRET');
    }

    public function test_admin_manages_settings_but_not_patients_records(): void
    {
        $cabinet = $this->makeCabinet();
        $admin = $this->member('admin', $cabinet);
        $patient = $this->patient($cabinet);

        $this->actingAs($admin)->get('/parametres/equipe')->assertOk();
        $this->actingAs($admin)->post("/patients/{$patient->id}/consultations")->assertForbidden();
    }

    public function test_only_the_owner_manages_the_team(): void
    {
        $cabinet = $this->makeCabinet();
        $collab = $this->member('collaborateur', $cabinet);
        $assistant = $this->member('assistante', $cabinet);

        $this->actingAs($collab)->post('/parametres/equipe', ['name' => 'X', 'email' => 'x@example.test', 'role' => 'assistante'])->assertForbidden();
        $this->actingAs($assistant)->get('/parametres/export/telecharger')->assertForbidden();
    }

    public function test_a_user_without_an_active_membership_is_signed_out(): void
    {
        $cabinet = $this->makeCabinet();
        $user = $this->member('assistante', $cabinet);
        $user->memberships()->update(['is_active' => false]);

        $this->actingAs($user)->get('/dashboard')->assertRedirect('/login');
        $this->assertGuest();
    }
}
