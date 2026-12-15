<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Appointment;
use App\Models\DoctorSchedule;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AgendaTest extends TestCase
{
    use Builds, RefreshDatabase;

    private function setUpDay(): array
    {
        $cabinet = $this->makeCabinet();
        $doctor = $this->member('titulaire', $cabinet);
        $assistant = $this->member('assistante', $cabinet);
        $patient = $this->patient($cabinet);
        $this->inCabinet($cabinet, function () use ($doctor) {
            foreach (range(1, 7) as $d) {
                DoctorSchedule::create(['doctor_id' => $doctor->id, 'weekday' => $d, 'starts_at' => '08:00', 'ends_at' => '20:00']);
            }
        });
        $day = CarbonImmutable::now('Africa/Casablanca')->addDays(2)->format('Y-m-d');

        return [$cabinet, $doctor, $assistant, $patient, $day];
    }

    public function test_assistant_books_an_appointment_in_local_time(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $day] = $this->setUpDay();

        $this->actingAs($assistant)->postJson('/appointments', [
            'patient_id' => $patient->id, 'doctor_id' => $doctor->id, 'starts_at' => "{$day}T10:00", 'reason' => 'Fièvre',
        ])->assertOk()->assertJsonPath('appointment.status', 'planned');

        $a = $this->inCabinet($cabinet, fn () => Appointment::first());
        $this->assertSame("{$day} 10:00", $a->starts_at->setTimezone('Africa/Casablanca')->format('Y-m-d H:i'));
        $this->assertSame(20, (int) $a->starts_at->diffInMinutes($a->ends_at));
    }

    public function test_overlap_is_refused_unless_forced(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $day] = $this->setUpDay();
        $payload = ['patient_id' => $patient->id, 'doctor_id' => $doctor->id, 'starts_at' => "{$day}T10:00"];

        $this->actingAs($assistant)->postJson('/appointments', $payload)->assertOk();
        $this->actingAs($assistant)->postJson('/appointments', array_merge($payload, ['starts_at' => "{$day}T10:10"]))
            ->assertStatus(422)->assertJsonValidationErrors('conflict');
        $this->actingAs($assistant)->postJson('/appointments', array_merge($payload, ['starts_at' => "{$day}T10:10", 'force' => true]))
            ->assertOk()->assertJsonPath('appointment.forced_overbooking', true);
    }

    public function test_status_transitions_follow_the_workflow(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $day] = $this->setUpDay();
        $id = $this->actingAs($assistant)->postJson('/appointments', ['patient_id' => $patient->id, 'doctor_id' => $doctor->id, 'starts_at' => "{$day}T11:00"])
            ->json('appointment.id');

        $this->actingAs($assistant)->postJson("/appointments/{$id}/status", ['status' => 'done'])->assertStatus(422);
        $this->actingAs($assistant)->postJson("/appointments/{$id}/status", ['status' => 'arrived'])->assertOk();
        $this->actingAs($assistant)->postJson("/appointments/{$id}/status", ['status' => 'cancelled', 'cancel_reason' => 'Patient reparti'])->assertOk();
    }

    public function test_offline_snapshot_contains_the_agenda_for_allowed_members_only(): void
    {
        [$cabinet, $doctor, $assistant, $patient, $day] = $this->setUpDay();
        $today = CarbonImmutable::now('Africa/Casablanca')->format('Y-m-d');
        $this->inCabinet($cabinet, fn () => Appointment::create([
            'doctor_id' => $doctor->id, 'patient_id' => $patient->id,
            'starts_at' => CarbonImmutable::parse("{$today} 23:00", 'Africa/Casablanca')->utc(),
            'ends_at' => CarbonImmutable::parse("{$today} 23:20", 'Africa/Casablanca')->utc(),
        ]));

        $this->actingAs($assistant)->getJson('/offline/snapshot')->assertForbidden();

        $assistant->memberships()->update(['offline_allowed' => true]);
        $this->actingAs($assistant)->getJson('/offline/snapshot')
            ->assertOk()
            ->assertJsonCount(1, 'appointments')
            ->assertJsonPath('patients.0.id', $patient->id);
    }
}
