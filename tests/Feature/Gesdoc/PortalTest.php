<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\Cabinet;
use App\Models\DoctorSchedule;
use App\Models\Patient;
use App\Models\User;
use App\Services\AgendaService;
use App\Services\Reminders\Channel;
use App\Services\Reminders\ReminderService;
use App\Services\Reminders\SendResult;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Section 4.14: public page, online booking with an SMS code, list and move of appointments. */
class PortalTest extends TestCase
{
    use Builds, RefreshDatabase;

    /** @var list<array{string, string}> */
    private array $outbox = [];

    private Cabinet $cabinet;

    private User $doctor;

    private AppointmentType $type;

    protected function setUp(): void
    {
        parent::setUp();
        $outbox = &$this->outbox;
        $fake = new class($outbox) implements Channel
        {
            public function __construct(private array &$outbox) {}

            public function name(): string
            {
                return 'fake';
            }

            public function send(string $recipient, string $body): SendResult
            {
                $this->outbox[] = [$recipient, $body];

                return SendResult::sent('fake-1');
            }
        };
        $service = app(ReminderService::class);
        $service->useChannel('sms', $fake);
        $service->useChannel('whatsapp', $fake);
        $this->app->instance(ReminderService::class, $service);

        // Monday 14 December 2026, 08:00 in Casablanca.
        Carbon::setTestNow(CarbonImmutable::parse('2026-12-14 08:00', 'Africa/Casablanca'));

        $this->cabinet = $this->makeCabinet('Cabinet Atlas');
        $this->cabinet->forceFill(['slug' => 'cabinet-atlas', 'sms_credits' => 10, 'phone' => '0522000000', 'address' => '12 rue des Fleurs',
            'settings' => ['portal_enabled' => true, 'portal_booking' => true, 'portal_message' => 'Parking devant le cabinet.']])->save();
        $this->doctor = $this->member('titulaire', $this->cabinet, ['name' => 'Karim Alami', 'title' => 'Dr']);
        $this->type = $this->inCabinet($this->cabinet, function () {
            foreach ([1, 2, 3, 4, 5] as $weekday) {
                DoctorSchedule::create(['doctor_id' => $this->doctor->id, 'weekday' => $weekday, 'starts_at' => '09:00', 'ends_at' => '12:00']);
            }
            AppointmentType::create(['name' => 'Suivi interne', 'duration_minutes' => 15, 'color' => '#000000', 'active' => true, 'online' => false, 'position' => 1]);

            return AppointmentType::create(['name' => 'Consultation', 'duration_minutes' => 20, 'color' => '#0f766e', 'active' => true, 'online' => true, 'position' => 2]);
        });
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function local(string $time): string
    {
        return CarbonImmutable::parse($time, 'Africa/Casablanca')->utc()->toIso8601String();
    }

    private function lastCode(): string
    {
        $this->assertNotEmpty($this->outbox, 'no SMS sent');
        preg_match('/\b(\d{6})\b/', end($this->outbox)[1], $m);

        return $m[1];
    }

    private function hold(string $localStart, array $overrides = [])
    {
        return $this->post('/c/cabinet-atlas/rdv', $overrides + [
            'doctor_id' => $this->doctor->id, 'type_id' => $this->type->id, 'start' => $this->local($localStart),
            'last_name' => 'Bennani', 'first_name' => 'Sara', 'sex' => 'F', 'phone' => '06 11 22 33 44', 'reminders' => 1, 'consent' => 1,
        ]);
    }

    public function test_public_page_shows_the_cabinet_and_hides_when_disabled(): void
    {
        $this->get('/c/cabinet-atlas')->assertOk()
            ->assertSee('Cabinet Atlas')->assertSee('Parking devant le cabinet.')->assertSee('09:00 – 12:00')->assertSee('Prendre rendez-vous');
        $this->get('/c/cabinet-atlas?lang=ar')->assertOk()->assertSee('dir="rtl"', false);

        $this->cabinet->forceFill(['settings' => ['portal_enabled' => false]])->save();
        $this->get('/c/cabinet-atlas')->assertNotFound();
        $this->get('/c/inconnu')->assertNotFound();

        $this->cabinet->forceFill(['settings' => ['portal_enabled' => true], 'status' => 'suspended'])->save();
        $this->get('/c/cabinet-atlas')->assertNotFound();
    }

    public function test_booking_page_lists_only_online_types_and_free_slots(): void
    {
        $this->inCabinet($this->cabinet, fn () => Appointment::create([
            'doctor_id' => $this->doctor->id, 'patient_id' => $this->patient($this->cabinet)->id,
            'starts_at' => CarbonImmutable::parse('2026-12-14 10:20', 'Africa/Casablanca'), 'ends_at' => CarbonImmutable::parse('2026-12-14 10:40', 'Africa/Casablanca'), 'status' => 'planned',
        ]));

        $page = $this->get('/c/cabinet-atlas/rdv')->assertOk();
        $page->assertSee('Consultation')->assertDontSee('Suivi interne');
        $page->assertSee('value="'.$this->local('2026-12-14 10:00').'"', false);
        $page->assertDontSee('value="'.$this->local('2026-12-14 09:40').'"', false); // under the 2-hour notice
        $page->assertDontSee('value="'.$this->local('2026-12-14 10:20').'"', false); // taken
        $page->assertSee('value="'.$this->local('2026-12-14 10:40').'"', false);
    }

    public function test_free_slots_follow_hours_appointments_and_notice(): void
    {
        $slots = $this->inCabinet($this->cabinet, function () {
            Appointment::create([
                'doctor_id' => $this->doctor->id, 'patient_id' => $this->patient($this->cabinet)->id,
                'starts_at' => CarbonImmutable::parse('2026-12-15 09:10', 'Africa/Casablanca'), 'ends_at' => CarbonImmutable::parse('2026-12-15 09:32', 'Africa/Casablanca'), 'status' => 'confirmed',
            ]);

            return (new AgendaService($this->cabinet))->freeSlots($this->doctor->id, 30, CarbonImmutable::parse('2026-12-15 00:00', 'Africa/Casablanca'), 1);
        });

        $times = array_map(fn ($s) => $s->setTimezone('Africa/Casablanca')->format('H:i'), $slots['2026-12-15']);
        $this->assertSame(['09:35', '10:05', '10:35', '11:05'], $times);
    }

    public function test_full_booking_flow_creates_the_patient_and_the_appointment(): void
    {
        $this->hold('2026-12-15 09:20')->assertRedirect('/c/cabinet-atlas/code');
        $this->assertCount(1, $this->outbox);
        $this->assertSame('+212611223344', $this->outbox[0][0]);
        $this->assertStringContainsString('Cabinet Atlas', $this->outbox[0][1]);
        $this->assertSame(9, $this->cabinet->fresh()->sms_credits);

        $this->get('/c/cabinet-atlas/code')->assertOk()->assertSee('44');
        $this->post('/c/cabinet-atlas/code', ['code' => '000000'])->assertSessionHasErrors('code');

        $response = $this->post('/c/cabinet-atlas/code', ['code' => $this->lastCode()]);
        $appointment = Appointment::withoutGlobalScopes()->firstOrFail();
        $response->assertRedirect('/r/'.$appointment->reminder_token.'?nouveau=1');

        $this->assertSame('online', $appointment->source);
        $this->assertSame('planned', $appointment->status);
        $this->assertSame($this->type->id, $appointment->appointment_type_id);
        $this->assertTrue($appointment->starts_at->eq(CarbonImmutable::parse('2026-12-15 09:20', 'Africa/Casablanca')));

        $patient = Patient::withoutGlobalScopes()->findOrFail($appointment->patient_id);
        $this->assertSame('BENNANI', $patient->last_name);
        $this->assertSame('+212611223344', $patient->phone);
        $this->assertNotNull($patient->consent_reminders_at);
        $this->assertSame($this->cabinet->id, $patient->cabinet_id);

        $this->get('/r/'.$appointment->reminder_token.'?nouveau=1')->assertOk()->assertSee('Votre rendez-vous est enregistré')->assertSee('Déplacer');

        // A second booking with the same identity reuses the patient file.
        $this->hold('2026-12-16 09:00', ['last_name' => 'bennani'])->assertRedirect('/c/cabinet-atlas/code');
        $this->post('/c/cabinet-atlas/code', ['code' => $this->lastCode()])->assertRedirect();
        $this->assertSame(1, Patient::withoutGlobalScopes()->count());
        $this->assertSame(2, Appointment::withoutGlobalScopes()->count());
    }

    public function test_a_slot_taken_meanwhile_is_refused(): void
    {
        $this->hold('2026-12-15 09:20')->assertRedirect('/c/cabinet-atlas/code');
        $code = $this->lastCode();
        $this->inCabinet($this->cabinet, fn () => Appointment::create([
            'doctor_id' => $this->doctor->id, 'patient_id' => $this->patient($this->cabinet)->id,
            'starts_at' => CarbonImmutable::parse('2026-12-15 09:10', 'Africa/Casablanca'), 'ends_at' => CarbonImmutable::parse('2026-12-15 09:30', 'Africa/Casablanca'), 'status' => 'planned',
        ]));

        $this->post('/c/cabinet-atlas/code', ['code' => $code])->assertRedirect()->assertSessionHasErrors('start');
        $this->assertSame(1, Appointment::withoutGlobalScopes()->count());

        $this->hold('2026-12-15 09:10')->assertSessionHasErrors('start');
        $this->hold('2026-12-14 08:30')->assertSessionHasErrors('start');
    }

    public function test_codes_are_limited(): void
    {
        $this->hold('2026-12-15 09:20');
        for ($i = 0; $i < 5; $i++) {
            $this->post('/c/cabinet-atlas/code', ['code' => '000000'])->assertSessionHasErrors('code');
        }
        $this->post('/c/cabinet-atlas/code', ['code' => $this->lastCode()])->assertSessionHasErrors('code');
        $this->assertSame(0, Appointment::withoutGlobalScopes()->count());

        // Three codes per number and per hour.
        $this->hold('2026-12-15 09:20');
        $this->hold('2026-12-15 09:20');
        $this->hold('2026-12-15 09:20')->assertSessionHasErrors('phone');
        $this->assertCount(3, $this->outbox);
    }

    public function test_booking_closed_or_without_consent_is_refused(): void
    {
        $this->hold('2026-12-15 09:20', ['consent' => 0])->assertSessionHasErrors('consent');

        $this->cabinet->forceFill(['settings' => ['portal_enabled' => true, 'portal_booking' => false]])->save();
        $this->get('/c/cabinet-atlas')->assertOk()->assertDontSee('Prendre rendez-vous');
        $this->get('/c/cabinet-atlas/rdv')->assertNotFound();
        $this->hold('2026-12-15 09:20')->assertNotFound();
        $this->assertCount(0, $this->outbox);
    }

    public function test_my_appointments_need_the_code_and_show_no_medical_data(): void
    {
        $patient = $this->patient($this->cabinet, ['first_name' => 'Sara', 'phone' => '+212611223344']);
        $this->inCabinet($this->cabinet, fn () => Appointment::create([
            'doctor_id' => $this->doctor->id, 'patient_id' => $patient->id, 'appointment_type_id' => $this->type->id, 'reason' => 'Suivi diabète',
            'starts_at' => CarbonImmutable::parse('2026-12-17 10:00', 'Africa/Casablanca'), 'ends_at' => CarbonImmutable::parse('2026-12-17 10:20', 'Africa/Casablanca'), 'status' => 'planned',
        ]));

        $this->get('/c/cabinet-atlas/mes-rdv')->assertOk()->assertDontSee('10:00');
        $this->post('/c/cabinet-atlas/mes-rdv', ['phone' => '0611223344'])->assertRedirect('/c/cabinet-atlas/code');
        $this->post('/c/cabinet-atlas/code', ['code' => $this->lastCode()])->assertRedirect('/c/cabinet-atlas/mes-rdv');

        $this->get('/c/cabinet-atlas/mes-rdv')->assertOk()->assertSee('10:00')->assertSee('Karim Alami')->assertDontSee('diabète');
    }

    public function test_move_respects_the_cutoff_and_sends_a_new_reminder(): void
    {
        $patient = $this->patient($this->cabinet, ['first_name' => 'Sara', 'phone' => '+212611223344', 'consent_reminders_at' => now()]);
        $appointment = $this->inCabinet($this->cabinet, fn () => Appointment::create([
            'doctor_id' => $this->doctor->id, 'patient_id' => $patient->id, 'appointment_type_id' => $this->type->id, 'reminder_token' => 'AbCdEf0123456789',
            'starts_at' => CarbonImmutable::parse('2026-12-15 10:00', 'Africa/Casablanca'), 'ends_at' => CarbonImmutable::parse('2026-12-15 10:20', 'Africa/Casablanca'), 'status' => 'confirmed',
        ]));

        // The day-before reminder goes out for the first time.
        $reminders = app(ReminderService::class);
        $this->assertSame(1, $reminders->run(CarbonImmutable::parse('2026-12-14 11:00', 'Africa/Casablanca'))['sent']);

        // Less than 24 hours before: the patient must call.
        Carbon::setTestNow(CarbonImmutable::parse('2026-12-14 11:00', 'Africa/Casablanca'));
        $this->get('/r/AbCdEf0123456789')->assertOk()->assertDontSee('Déplacer');
        $this->get('/r/AbCdEf0123456789/deplacer')->assertNotFound();

        $this->cabinet->forceFill(['settings' => ['portal_enabled' => true, 'portal_booking' => true, 'portal_change_hours' => 12]])->save();
        $this->get('/r/AbCdEf0123456789/deplacer')->assertOk()->assertSee('value="'.$this->local('2026-12-16 09:00').'"', false);
        $this->post('/r/AbCdEf0123456789/deplacer', ['start' => $this->local('2026-12-16 09:00')])->assertRedirect('/r/AbCdEf0123456789?deplace=1');

        $appointment = $appointment->fresh();
        $this->assertSame('planned', $appointment->status);
        $this->assertTrue($appointment->starts_at->eq(CarbonImmutable::parse('2026-12-16 09:00', 'Africa/Casablanca')));
        $this->assertNotNull($appointment->moved_at);

        // A new day-before reminder goes out for the new date.
        $this->assertSame(1, $reminders->run(CarbonImmutable::parse('2026-12-15 11:00', 'Africa/Casablanca'))['sent']);
        $this->assertStringContainsString('16/12/2026', end($this->outbox)[1]);
    }

    public function test_portal_settings_validate_the_address(): void
    {
        $other = $this->makeCabinet('Autre');
        $other->forceFill(['slug' => 'pris'])->save();
        $this->actingAs($this->doctor);
        $base = ['portal_enabled' => true, 'portal_booking' => true, 'portal_days_ahead' => 30, 'portal_min_notice_hours' => 2, 'portal_change_hours' => 24,
            'portal_code_template' => ['fr' => 'Code {code}', 'ar' => 'رمز {code}']];

        $this->get('/parametres/portail')->assertOk();
        $this->post('/parametres/portail', $base + ['slug' => 'Dr Alami'])->assertSessionHasErrors('slug');
        $this->post('/parametres/portail', $base + ['slug' => 'pris'])->assertSessionHasErrors('slug');
        $this->post('/parametres/portail', $base + ['slug' => 'admin'])->assertSessionHasErrors('slug');
        $this->post('/parametres/portail', $base + ['slug' => ''])->assertSessionHasErrors('slug');
        $this->post('/parametres/portail', ['slug' => 'dr-alami'] + array_replace($base, ['portal_code_template' => ['fr' => 'sans code', 'ar' => 'رمز {code}']]))->assertSessionHasErrors('portal_code_template.fr');

        $this->post('/parametres/portail', $base + ['slug' => 'dr-alami', 'portal_map_url' => 'https://maps.example.com/x'])->assertSessionHasNoErrors();
        $cabinet = $this->cabinet->fresh();
        $this->assertSame('dr-alami', $cabinet->slug);
        $this->assertSame('https://maps.example.com/x', $cabinet->setting('portal_map_url'));
        $this->get('/c/dr-alami')->assertOk();

        $this->actingAs($this->member('assistante', $this->cabinet));
        $this->post('/parametres/portail', $base + ['slug' => 'autre'])->assertForbidden();
    }
}
