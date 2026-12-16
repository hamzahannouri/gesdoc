<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Appointment;
use App\Models\Cabinet;
use App\Models\FollowUpReminder;
use App\Models\Patient;
use App\Models\ReminderMessage;
use App\Models\User;
use App\Services\Reminders\Channel;
use App\Services\Reminders\ReminderService;
use App\Services\Reminders\SendResult;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Section 4.9: reminders the day before and 2 hours before, link, templates, credits, follow-ups. */
class ReminderTest extends TestCase
{
    use Builds, RefreshDatabase;

    private ReminderService $service;

    /** @var list<array{string, string}> */
    private array $outbox = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = app(ReminderService::class);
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
        $this->service->useChannel('sms', $fake);
        $this->service->useChannel('whatsapp', $fake);
    }

    private function at(string $local): CarbonImmutable
    {
        $now = CarbonImmutable::parse($local, 'Africa/Casablanca');
        Carbon::setTestNow($now);

        return $now;
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    /** @return array{0: Cabinet, 1: User, 2: Patient} */
    private function setUpCabinet(bool $consent = true, int $credits = 10): array
    {
        $cabinet = $this->makeCabinet('Cabinet Atlas');
        $cabinet->update(['sms_credits' => $credits]);
        $doctor = $this->member('titulaire', $cabinet);
        $patient = $this->patient($cabinet, ['first_name' => 'Sara', 'phone' => '+212611223344', 'consent_reminders_at' => $consent ? now() : null]);

        return [$cabinet, $doctor, $patient];
    }

    private function appointment(Cabinet $cabinet, User $doctor, Patient $patient, string $localStart, array $attributes = []): Appointment
    {
        $start = CarbonImmutable::parse($localStart, 'Africa/Casablanca');

        return $this->inCabinet($cabinet, fn () => Appointment::create($attributes + [
            'doctor_id' => $doctor->id, 'patient_id' => $patient->id,
            'starts_at' => $start, 'ends_at' => $start->addMinutes(20), 'status' => 'planned', 'reason' => 'Suivi diabète',
        ]));
    }

    public function test_day_before_reminder_is_sent_once_with_the_link_and_without_the_reason(): void
    {
        $this->at('2026-12-14 09:00');
        [$cabinet, $doctor, $patient] = $this->setUpCabinet();
        $appointment = $this->appointment($cabinet, $doctor, $patient, '2026-12-15 10:30');

        // Before 10:00 the day-before reminder waits.
        $this->assertSame(0, $this->service->run($this->at('2026-12-14 09:30'))['sent']);

        $this->assertSame(1, $this->service->run($this->at('2026-12-14 11:00'))['sent']);
        $this->assertSame(0, $this->service->run($this->at('2026-12-14 11:05'))['sent']);

        $this->assertCount(1, $this->outbox);
        [$to, $body] = $this->outbox[0];
        $this->assertSame('+212611223344', $to);
        $this->assertStringContainsString('Sara', $body);
        $this->assertStringContainsString('15/12/2026 à 10:30', $body);
        $this->assertStringContainsString('Cabinet Atlas', $body);
        $this->assertStringContainsString('/r/'.$appointment->fresh()->reminder_token, $body);
        $this->assertStringNotContainsString('diabète', $body);

        $message = $this->inCabinet($cabinet, fn () => ReminderMessage::first());
        $this->assertSame('sent', $message->status);
        $this->assertSame(1, $message->credits);
        $this->assertSame(9, $cabinet->fresh()->sms_credits);
    }

    public function test_no_reminder_without_consent_or_outside_the_sending_hours(): void
    {
        $this->at('2026-12-14 09:00');
        [$cabinet, $doctor, $patient] = $this->setUpCabinet(consent: false);
        $this->appointment($cabinet, $doctor, $patient, '2026-12-15 10:30');
        $this->assertSame(0, $this->service->run($this->at('2026-12-14 11:00'))['sent']);

        $patient->update(['consent_reminders_at' => now()]);
        $this->assertSame(0, $this->service->run($this->at('2026-12-14 20:30'))['sent']);
        $this->assertSame(1, $this->service->run($this->at('2026-12-14 19:55'))['sent']);
    }

    public function test_two_hours_reminder_only_for_appointments_booked_earlier(): void
    {
        $this->at('2026-12-15 08:00');
        [$cabinet, $doctor, $patient] = $this->setUpCabinet();
        $this->appointment($cabinet, $doctor, $patient, '2026-12-15 13:00');
        $this->at('2026-12-15 11:30');
        $other = $this->patient($cabinet, ['phone' => '+212622000000', 'consent_reminders_at' => now()]);
        $this->appointment($cabinet, $doctor, $other, '2026-12-15 12:45');

        $this->assertSame(0, $this->service->run($this->at('2026-12-15 10:30'))['sent']);
        $this->assertSame(1, $this->service->run($this->at('2026-12-15 11:31'))['sent']);
        $this->assertSame('two_hours', $this->inCabinet($cabinet, fn () => ReminderMessage::first())->kind);
    }

    public function test_without_credits_the_sms_fails_and_the_history_says_why(): void
    {
        $this->at('2026-12-14 09:00');
        [$cabinet, $doctor, $patient] = $this->setUpCabinet(credits: 0);
        $this->appointment($cabinet, $doctor, $patient, '2026-12-15 10:30');

        $this->assertSame(1, $this->service->run($this->at('2026-12-14 11:00'))['failed']);
        $this->assertSame([], $this->outbox);

        $assistant = $this->member('assistante', $cabinet);
        $this->actingAs($assistant)->get('/rappels?statut=failed')->assertOk()
            ->assertInertia(fn ($page) => $page->component('reminders/index')->where('messages.data.0.error', 'Crédits SMS épuisés'));

        // WhatsApp does not use SMS credits.
        $patient->update(['reminder_channel' => 'whatsapp']);
        $this->appointment($cabinet, $doctor, $patient, '2026-12-15 16:00');
        $this->assertSame(1, $this->service->run($this->at('2026-12-14 11:10'))['sent']);
    }

    public function test_patient_confirms_or_cancels_from_the_link(): void
    {
        $this->at('2026-12-14 09:00');
        [$cabinet, $doctor, $patient] = $this->setUpCabinet();
        $first = $this->appointment($cabinet, $doctor, $patient, '2026-12-15 10:30');
        $second = $this->appointment($cabinet, $doctor, $patient, '2026-12-15 11:30');
        $this->service->run($this->at('2026-12-14 11:00'));
        app(CurrentCabinet::class)->clear();

        $token = $first->fresh()->reminder_token;
        $this->get("/r/{$token}")->assertOk()->assertSee('Cabinet Atlas')->assertSee('10:30')->assertDontSee('diabète');
        $this->post("/r/{$token}", ['action' => 'confirm'])->assertOk()->assertSee('confirmé');
        $this->assertSame('confirmed', $first->fresh()->status);

        $this->post('/r/'.$second->fresh()->reminder_token, ['action' => 'cancel'])->assertOk();
        $this->assertSame('cancelled', $second->fresh()->status);
        $this->assertNotNull($second->fresh()->patient_answered_at);

        // After the start the link no longer changes anything.
        $this->at('2026-12-15 10:45');
        $this->post("/r/{$token}", ['action' => 'cancel'])->assertOk();
        $this->assertSame('confirmed', $first->fresh()->status);

        $this->get('/r/AAAAAAAAAAAAAAAA')->assertNotFound();
    }

    public function test_templates_are_saved_and_need_the_link(): void
    {
        [$cabinet, $doctor] = $this->setUpCabinet();
        $templates = config('gesdoc.default_settings.reminder_templates');
        $templates['day_before']['fr'] = 'RDV {date} {heure} au {cabinet}';

        $this->actingAs($doctor)->post('/parametres/rappels', ['reminders_enabled' => true, 'reminder_two_hours' => false, 'reminder_templates' => $templates])
            ->assertSessionHasErrors('reminder_templates.day_before.fr');

        $templates['day_before']['fr'] = 'Rappel {patient} : {date} {heure}, {cabinet}. {lien}';
        $this->actingAs($doctor)->post('/parametres/rappels', ['reminders_enabled' => true, 'reminder_two_hours' => false, 'reminder_templates' => $templates])
            ->assertSessionHasNoErrors();
        $cabinet->refresh();
        $this->assertFalse($cabinet->setting('reminder_two_hours'));
        $this->assertSame('Rappel {patient} : {date} {heure}, {cabinet}. {lien}', $cabinet->setting('reminder_templates.day_before.fr'));

        $this->actingAs($doctor)->get('/parametres/rappels')->assertOk()
            ->assertInertia(fn ($page) => $page->where('tab', 'rappels')->where('smsCredits', 10));
    }

    public function test_arabic_messages_and_sms_parts(): void
    {
        $this->at('2026-12-14 09:00');
        [$cabinet, $doctor, $patient] = $this->setUpCabinet();
        $patient->update(['preferred_language' => 'ar', 'first_name_ar' => 'سارة']);
        $this->appointment($cabinet, $doctor, $patient, '2026-12-15 10:30');
        $this->service->run($this->at('2026-12-14 11:00'));

        $this->assertStringContainsString('سارة', $this->outbox[0][1]);
        $this->assertSame(1, ReminderService::smsSegments(str_repeat('a', 160)));
        $this->assertSame(2, ReminderService::smsSegments(str_repeat('a', 161)));
        $this->assertSame(2, ReminderService::smsSegments(str_repeat('م', 71)));
        $this->assertGreaterThan(1, $this->inCabinet($cabinet, fn () => ReminderMessage::first())->credits);
    }

    public function test_follow_up_reminder_is_programmed_then_sent_when_due(): void
    {
        $this->at('2026-12-14 09:00');
        [$cabinet, $doctor, $patient] = $this->setUpCabinet();

        $this->actingAs($doctor)->post('/rappels/suivi', ['patient_id' => $patient->id, 'due_on' => '2026-12-20', 'subject' => 'Contrôle HbA1c'])
            ->assertSessionHasNoErrors();
        $followUp = $this->inCabinet($cabinet, fn () => FollowUpReminder::first());
        $this->assertSame($doctor->id, $followUp->doctor_id);

        $this->service->run($this->at('2026-12-19 11:00'));
        $this->assertSame([], $this->outbox);

        $this->service->run($this->at('2026-12-20 11:00'));
        $this->assertCount(1, $this->outbox);
        $this->assertStringNotContainsString('HbA1c', $this->outbox[0][1]);
        $this->assertSame('sent', $followUp->fresh()->status);

        // Another cabinet cannot touch it.
        $other = $this->member('titulaire', $this->makeCabinet());
        $this->actingAs($other)->post("/rappels/suivi/{$followUp->id}", ['status' => 'cancelled'])->assertNotFound();
    }

    public function test_sms_credits_command(): void
    {
        [$cabinet] = $this->setUpCabinet(credits: 0);
        $this->artisan('gesdoc:sms-credits', ['cabinet' => $cabinet->id, 'amount' => 500])->assertSuccessful();
        $this->assertSame(500, $cabinet->fresh()->sms_credits);
    }
}
