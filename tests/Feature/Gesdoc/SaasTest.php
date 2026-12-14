<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Act;
use App\Models\Cabinet;
use App\Models\Membership;
use App\Models\Patient;
use App\Models\Plan;
use App\Models\PromoCode;
use App\Models\ReminderMessage;
use App\Models\SubscriptionInvoice;
use App\Models\User;
use App\Services\Reminders\ReminderService;
use App\Services\Saas\SubscriptionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use ReflectionMethod;
use Tests\TestCase;
use ZipArchive;

/** Section 4.13: sign-up, trial, plans, quotas, GesDoc invoices, console and patient import. */
class SaasTest extends TestCase
{
    use Builds, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-14 12:00:00');
        config(['gesdoc.saas.signup_enabled' => true, 'gesdoc.saas.card_driver' => null]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function plan(string $code): Plan
    {
        return Plan::query()->where('code', $code)->firstOrFail();
    }

    /** A cabinet on a paid plan whose period runs a month from today. */
    private function paying(string $code, string $cycle = 'monthly'): array
    {
        $doctor = $this->member('titulaire');
        $cabinet = Cabinet::query()->find($doctor->current_cabinet_id);
        $cabinet->forceFill([
            'plan_id' => $this->plan($code)->id, 'billing_cycle' => $cycle, 'status' => 'active',
            'period_ends_at' => now()->addMonth()->startOfDay(), 'status_changed_at' => now(),
        ])->save();

        return [$cabinet->fresh(), $doctor];
    }

    public function test_signup_creates_a_trial_cabinet_and_leads_to_onboarding(): void
    {
        $this->get('/inscription')->assertOk()->assertInertia(fn ($page) => $page->component('auth/register'));

        $this->post('/inscription', [
            'cabinet_name' => 'Cabinet Atlas', 'city' => 'Rabat', 'name' => 'Salma Idrissi', 'email' => 'Salma@Example.ma',
            'phone' => '+212612345678', 'password' => 'Un-mot-de-passe-solide-2026', 'password_confirmation' => 'Un-mot-de-passe-solide-2026',
        ])->assertRedirect(route('onboarding.show'));

        $user = User::query()->where('email', 'salma@example.ma')->firstOrFail();
        $cabinet = Cabinet::query()->findOrFail($user->current_cabinet_id);
        $this->assertSame('trial', $cabinet->status);
        $this->assertSame('pro', $cabinet->plan->code);
        $this->assertTrue($cabinet->trial_ends_at->isSameDay(now()->addDays(14)));
        $this->assertNull($cabinet->onboarded_at);
        $this->assertSame('titulaire', Membership::query()->where('user_id', $user->id)->value('role'));
        $this->assertGreaterThan(0, $this->inCabinet($cabinet, fn () => Act::query()->count()));
        $this->assertSame(20, (int) $cabinet->fresh()->sms_credits);
        $this->assertAuthenticatedAs($user);

        // The dashboard sends the titulaire to onboarding until it is finished.
        $this->get('/dashboard')->assertRedirect(route('onboarding.show'));
        $this->get('/demarrage')->assertOk()->assertInertia(fn ($page) => $page->component('onboarding/index'));
        $this->post('/demarrage/terminer')->assertRedirect(route('dashboard'));
        $this->get('/dashboard')->assertOk();
    }

    public function test_signup_is_closed_when_disabled(): void
    {
        config(['gesdoc.saas.signup_enabled' => false]);
        $this->get('/inscription')->assertNotFound();
    }

    public function test_an_expired_trial_turns_read_only_then_suspended(): void
    {
        $doctor = $this->member('titulaire');
        $cabinet = Cabinet::query()->find($doctor->current_cabinet_id);
        $cabinet->forceFill(['status' => 'trial', 'plan_id' => $this->plan('pro')->id, 'trial_ends_at' => now()->subDay()])->save();
        $patient = $this->patient($cabinet);

        app(SubscriptionService::class)->runLifecycle();
        $this->assertSame('read_only', $cabinet->fresh()->status);

        // Reading works, writing is refused, the subscription page stays open.
        $this->actingAs($doctor)->get("/patients/{$patient->id}")->assertOk();
        $this->actingAs($doctor)->from('/patients')->post('/patients', ['last_name' => 'NOUVEAU', 'first_name' => 'Patient', 'sex' => 'M'])->assertRedirect('/patients');
        $this->assertSame(1, $this->inCabinet($cabinet, fn () => Patient::query()->count()));
        $this->actingAs($doctor)->postJson('/patients', ['last_name' => 'NOUVEAU'])->assertStatus(423);
        $this->actingAs($doctor)->get('/abonnement')->assertOk();

        Carbon::setTestNow(now()->addDays(31));
        app(SubscriptionService::class)->runLifecycle();
        $this->assertSame('suspended', $cabinet->fresh()->status);
        $this->actingAs($doctor)->get("/patients/{$patient->id}")->assertRedirect(route('subscription.index'));
        $this->actingAs($doctor)->get('/abonnement')->assertOk();
    }

    public function test_a_new_subscription_is_paid_by_transfer_and_confirmed_in_the_console(): void
    {
        $doctor = $this->member('titulaire');
        $cabinet = Cabinet::query()->find($doctor->current_cabinet_id);
        $cabinet->forceFill(['status' => 'trial', 'plan_id' => $this->plan('pro')->id, 'trial_ends_at' => now()->addDays(3)])->save();
        PromoCode::create(['code' => 'LANCEMENT', 'percent_off' => 50, 'months' => 2, 'active' => true]);
        $essentiel = $this->plan('essentiel');

        $quote = $this->actingAs($doctor)->postJson('/abonnement/devis', ['plan_id' => $essentiel->id, 'cycle' => 'monthly', 'promo_code' => 'lancement'])
            ->assertOk()->json();
        $this->assertSame('new', $quote['kind']);
        $this->assertSame(17450, $quote['discount_cents']);
        $this->assertSame(20940, $quote['total_cents']); // (349 - 50 %) + 20 % VAT

        $this->actingAs($doctor)->postJson('/abonnement/devis', ['plan_id' => $essentiel->id, 'cycle' => 'monthly', 'promo_code' => 'FAUX'])
            ->assertUnprocessable()->assertJsonValidationErrors('promo_code');

        $this->actingAs($doctor)->post('/abonnement/formule', ['plan_id' => $essentiel->id, 'cycle' => 'monthly', 'promo_code' => 'LANCEMENT'])->assertRedirect();
        $invoice = SubscriptionInvoice::withoutGlobalScopes()->where('cabinet_id', $cabinet->id)->sole();
        $this->assertSame('due', $invoice->status);
        $this->assertMatchesRegularExpression('/^GD-2026-\d{6}$/', $invoice->number);

        $this->actingAs($doctor)->post("/abonnement/factures/{$invoice->id}/payer", ['method' => 'card'])->assertSessionHasErrors('method');
        $this->actingAs($doctor)->post("/abonnement/factures/{$invoice->id}/payer", ['method' => 'transfer', 'reference' => 'VIR-123'])->assertRedirect();
        $this->assertSame('pending', $invoice->fresh()->status);
        $this->assertSame('trial', $cabinet->fresh()->status);

        $this->actingAs($doctor)->get("/abonnement/factures/{$invoice->id}")->assertOk()->assertSee($invoice->number);

        // A cabinet member cannot confirm its own payment.
        $this->actingAs($doctor)->post("/console/factures/{$invoice->id}/payee")->assertForbidden();

        $admin = $this->member('titulaire');
        $admin->forceFill(['is_super_admin' => true])->save();
        $this->actingAs($admin)->get('/console')->assertOk()->assertInertia(fn ($page) => $page->component('console/index')
            ->where('indicators.awaiting_transfer', 1)->has('pending', 1));
        $this->actingAs($admin)->post("/console/factures/{$invoice->id}/payee")->assertRedirect();

        $cabinet->refresh();
        $this->assertSame('paid', $invoice->fresh()->status);
        $this->assertSame('active', $cabinet->status);
        $this->assertSame($essentiel->id, $cabinet->plan_id);
        $this->assertSame(1, (int) $cabinet->promo_months_left);
        $this->assertTrue($cabinet->period_ends_at->isSameDay(now()->addMonth()));
        $this->assertSame(1, PromoCode::query()->where('code', 'LANCEMENT')->value('uses'));
    }

    public function test_an_upgrade_is_prorated_and_a_downgrade_waits_for_the_period_end(): void
    {
        [$cabinet, $doctor] = $this->paying('essentiel');
        $service = app(SubscriptionService::class);

        $quote = $service->quote($cabinet, $this->plan('pro'), 'monthly');
        $this->assertSame('upgrade', $quote['kind']);
        $this->assertGreaterThan(0, $quote['amount_cents']);
        $this->assertLessThanOrEqual(64900 - 34900, $quote['amount_cents']);

        $invoice = $this->inCabinet($cabinet, fn () => $service->change($cabinet, $this->plan('pro'), 'monthly'));
        $period = $cabinet->fresh()->period_ends_at;
        $service->markPaid($invoice, 'transfer', 'VIR-9');
        $cabinet->refresh();
        $this->assertSame('pro', $cabinet->plan->code);
        $this->assertTrue($cabinet->period_ends_at->eq($period));

        $this->actingAs($doctor)->post('/abonnement/formule', ['plan_id' => $this->plan('essentiel')->id, 'cycle' => 'monthly'])->assertRedirect();
        $cabinet->refresh();
        $this->assertSame('pro', $cabinet->plan->code);
        $this->assertSame($this->plan('essentiel')->id, $cabinet->next_plan_id);
    }

    public function test_cancelling_keeps_the_paid_period_then_closes_without_deleting(): void
    {
        [$cabinet, $doctor] = $this->paying('pro');
        $patient = $this->patient($cabinet);

        $this->actingAs($doctor)->post('/abonnement/resilier')->assertRedirect();
        $this->assertSame('active', $cabinet->fresh()->status);
        $this->assertNotNull($cabinet->fresh()->cancelled_at);

        Carbon::setTestNow(now()->addMonth()->addDays(2));
        app(SubscriptionService::class)->runLifecycle();
        $this->assertSame('cancelled', $cabinet->fresh()->status);

        // The export stays open; other writes are refused.
        $this->actingAs($doctor)->get('/parametres/export/telecharger')->assertOk();
        $this->actingAs($doctor)->postJson('/patients', ['last_name' => 'X'])->assertStatus(423);

        Carbon::setTestNow(now()->addDays(91));
        app(SubscriptionService::class)->runLifecycle();
        $this->assertSame('closed', $cabinet->fresh()->status);
        $this->assertTrue(Patient::withoutGlobalScopes()->whereKey($patient->id)->exists());
    }

    public function test_plan_quotas_limit_the_team(): void
    {
        [$cabinet, $doctor] = $this->paying('essentiel'); // 1 doctor, 2 users
        $this->member('assistante', $cabinet);

        $this->actingAs($doctor)->post('/parametres/equipe', ['name' => 'Autre', 'email' => 'autre@example.ma', 'role' => 'assistante'])
            ->assertSessionHasErrors('email');

        $cabinet->forceFill(['plan_id' => $this->plan('pro')->id])->save();
        $this->actingAs($doctor)->post('/parametres/equipe', ['name' => 'Autre', 'email' => 'autre@example.ma', 'role' => 'assistante'])
            ->assertSessionHasNoErrors();
    }

    public function test_essentiel_hides_pro_modules_and_sends_reminders_by_email(): void
    {
        [$cabinet, $doctor] = $this->paying('essentiel');

        $this->actingAs($doctor)->get('/statistiques')->assertRedirect(route('subscription.index'));
        $this->actingAs($doctor)->getJson('/statistiques')->assertStatus(402);
        $this->actingAs($doctor)->get('/abonnement')->assertOk()->assertInertia(fn ($page) => $page->component('subscription/index')
            ->where('cabinet.features', []));

        $patient = $this->patient($cabinet, ['email' => 'patient@example.ma', 'reminder_channel' => 'sms']);
        $message = $this->inCabinet($cabinet, function () use ($patient) {
            $method = new ReflectionMethod(ReminderService::class, 'newMessage');

            return $method->invoke(app(ReminderService::class), $patient, 'manual', 'Bonjour', []);
        });
        $this->assertInstanceOf(ReminderMessage::class, $message);
        $this->assertSame('email', $message->channel);
        $this->assertSame('patient@example.ma', $message->recipient);

        // A pilot cabinet (no plan) keeps every module.
        $pilot = $this->member('titulaire');
        $this->actingAs($pilot)->get('/statistiques')->assertOk();
    }

    public function test_the_console_is_for_platform_admins_only(): void
    {
        [$cabinet, $doctor] = $this->paying('pro');
        $this->actingAs($doctor)->get('/console')->assertForbidden();
        $this->actingAs($doctor)->get('/console/offre')->assertForbidden();

        $admin = $this->member('titulaire');
        $admin->forceFill(['is_super_admin' => true])->save();
        $this->actingAs($admin)->post("/console/cabinets/{$cabinet->id}/suspendre", ['reason' => 'Impayé'])->assertRedirect();
        $this->assertSame('suspended', $cabinet->fresh()->status);
        $this->actingAs($admin)->post("/console/cabinets/{$cabinet->id}/reactiver")->assertRedirect();
        $this->assertSame('active', $cabinet->fresh()->status);

        $this->actingAs($admin)->get('/console/offre')->assertOk()->assertInertia(fn ($page) => $page->component('console/offers')->has('plans', 3));
        $this->actingAs($admin)->post('/console/offre/codes', ['code' => 'medecins26', 'percent_off' => 30, 'months' => 3, 'active' => true])->assertSessionHasNoErrors();
        $this->assertTrue(PromoCode::query()->where('code', 'MEDECINS26')->exists());

        $this->actingAs($admin)->post('/console/annonces', ['level' => 'maintenance', 'message_fr' => 'Maintenance dimanche à 2 h.', 'starts_at' => now()->subHour()->toDateTimeString()])
            ->assertSessionHasNoErrors();
        $this->actingAs($doctor)->get('/abonnement')->assertInertia(fn ($page) => $page->has('announcements', 1));
    }

    public function test_patients_are_imported_from_a_csv_file(): void
    {
        $doctor = $this->member('titulaire');
        $cabinet = Cabinet::query()->find($doctor->current_cabinet_id);
        $this->patient($cabinet, ['last_name' => 'ALAOUI', 'first_name' => 'Karim', 'birth_date' => '1975-03-02']);

        $csv = "Nom;Prénom;Sexe;Date de naissance;Téléphone\n"
            ."ALAOUI;Karim;M;02/03/1975;0611111111\n"
            ."BENNANI;Sara;Femme;15/07/1990;0622222222\n"
            .";SansNom;F;;\n"
            ."CHRAIBI;Omar;homme;1988-11-30;\n";
        $file = UploadedFile::fake()->createWithContent('patients.csv', $csv);

        $preview = $this->actingAs($doctor)->post('/patients-import/apercu', ['file' => $file], ['Accept' => 'application/json'])->assertOk()->json();
        $this->assertSame(4, $preview['rows']);
        $this->assertSame(0, $preview['mapping']['last_name']);
        $this->assertSame(3, $preview['mapping']['birth_date']);

        $report = $this->actingAs($doctor)->postJson('/patients-import', ['token' => $preview['token'], 'mapping' => $preview['mapping']])->assertOk()->json();
        $this->assertSame(2, $report['imported']);
        $this->assertSame(1, $report['duplicates']);
        $this->assertCount(1, $report['errors']);
        $this->assertSame('F', $this->inCabinet($cabinet, fn () => Patient::query()->where('last_name', 'BENNANI')->value('sex')));

        // The rows are used once.
        $this->actingAs($doctor)->postJson('/patients-import', ['token' => $preview['token'], 'mapping' => $preview['mapping']])->assertUnprocessable();
    }

    public function test_patients_are_imported_from_an_excel_file(): void
    {
        $doctor = $this->member('titulaire');
        $path = tempnam(sys_get_temp_dir(), 'xlsx');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::OVERWRITE);
        $zip->addFromString('xl/workbook.xml', '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets><sheet name="P" sheetId="1"/></sheets></workbook>');
        $zip->addFromString('xl/sharedStrings.xml', '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Nom</t></si><si><t>Prénom</t></si><si><t>Sexe</t></si><si><t>TAZI</t></si><si><t>Nadia</t></si><si><t>F</t></si></sst>');
        $zip->addFromString('xl/worksheets/sheet1.xml', '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
            .'<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="inlineStr"><is><t>Naissance</t></is></c></row>'
            .'<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" t="s"><v>4</v></c><c r="C2" t="s"><v>5</v></c><c r="D2"><v>32874</v></c></row>'
            .'</sheetData></worksheet>');
        $zip->close();

        $file = new UploadedFile($path, 'patients.xlsx', null, null, true);
        $preview = $this->actingAs($doctor)->post('/patients-import/apercu', ['file' => $file], ['Accept' => 'application/json'])->assertOk()->json();
        $this->assertSame(['Nom', 'Prénom', 'Sexe', 'Naissance'], $preview['headers']);

        $report = $this->actingAs($doctor)->postJson('/patients-import', ['token' => $preview['token'], 'mapping' => $preview['mapping']])->assertOk()->json();
        $this->assertSame(1, $report['imported']);
        $cabinet = Cabinet::query()->find($doctor->current_cabinet_id);
        $this->assertSame('1990-01-01', $this->inCabinet($cabinet, fn () => Patient::query()->where('last_name', 'TAZI')->first()->birth_date->toDateString()));
    }
}
