<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Act;
use App\Models\Cabinet;
use App\Models\Membership;
use App\Models\Patient;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Services\UsageMeter;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;
use Mockery;
use Tests\TestCase;

/** SaaS platform: super-admin, subscriptions, account limits, modules, Google sign-in. */
class PlatformTest extends TestCase
{
    use Builds, RefreshDatabase;

    private function platformAdmin(): User
    {
        $user = User::factory()->create();
        $user->forceFill(['is_super_admin' => true])->save();

        return $user;
    }

    private function subscribe(Cabinet $cabinet, string $plan = 'cabinet', array $attributes = []): Subscription
    {
        return $cabinet->subscription()->create($attributes + [
            'plan_id' => Plan::query()->where('code', $plan)->value('id'),
            'billing_cycle' => 'monthly',
            'status' => 'active',
            'started_on' => today(),
            'current_period_end' => today()->addMonth(),
        ]);
    }

    public function test_platform_admin_sees_the_platform_and_is_sent_away_from_cabinet_screens(): void
    {
        $admin = $this->platformAdmin();
        $cabinet = $this->makeCabinet('Cabinet Visible');
        $this->subscribe($cabinet);
        $patient = $this->patient($cabinet, ['last_name' => 'SECRET']);

        $this->actingAs($admin)->get('/plateforme')->assertOk();
        $this->actingAs($admin)->get('/plateforme/cabinets')->assertOk()->assertSee('Cabinet Visible')->assertDontSee('SECRET');
        $this->actingAs($admin)->get("/plateforme/cabinets/{$cabinet->id}")->assertOk()->assertDontSee('SECRET');

        $this->actingAs($admin)->get('/dashboard')->assertRedirect('/plateforme');
        $this->actingAs($admin)->get('/patients')->assertRedirect('/plateforme');
        $this->actingAs($admin)->get("/patients/{$patient->id}")->assertRedirect('/plateforme');
    }

    public function test_platform_requests_cannot_read_patient_rows_even_with_raw_sql(): void
    {
        $this->requiresPostgres();
        $cabinet = $this->makeCabinet();
        $this->patient($cabinet);
        $current = app(CurrentCabinet::class);

        $current->lockOut();
        $this->assertSame(0, Patient::query()->count());
        $this->assertSame(0, (int) DB::selectOne('select count(*) as n from patients')->n);

        // Measuring the volume lifts the filter for aggregates only, then puts it back.
        $usage = app(UsageMeter::class)->measure($cabinet);
        $this->assertSame(1, $usage->patients_count);
        $this->assertGreaterThan(0, $usage->db_bytes);
        $this->assertSame(0, (int) DB::selectOne('select count(*) as n from patients')->n);
    }

    public function test_cabinet_members_cannot_open_the_platform(): void
    {
        $this->actingAs($this->member('titulaire'))->get('/plateforme')->assertForbidden();
        $this->actingAs($this->member('titulaire'))->get('/plateforme/cabinets')->assertForbidden();
    }

    public function test_platform_admin_creates_a_cabinet_with_its_metier_plan_and_titulaire(): void
    {
        Notification::fake();
        $admin = $this->platformAdmin();
        $plan = Plan::query()->where('code', 'essentiel')->firstOrFail();

        $this->actingAs($admin)->post('/plateforme/cabinets', [
            'name' => 'Cabinet Dentaire Sourire',
            'city' => 'Rabat',
            'metier' => 'dentiste',
            'extra_modules' => ['depenses'],
            'plan_id' => $plan->id,
            'billing_cycle' => 'yearly',
            'trial_days' => 14,
            'owner_name' => 'Nadia Tazi',
            'owner_email' => 'Nadia@Example.ma',
        ])->assertRedirect();

        $cabinet = Cabinet::query()->where('name', 'Cabinet Dentaire Sourire')->firstOrFail();
        $this->assertSame('dentiste', $cabinet->metier);
        $this->assertSame('Chirurgien-dentiste', $cabinet->specialty);
        $this->assertTrue($cabinet->hasModule('schema_dentaire'));
        $this->assertTrue($cabinet->hasModule('depenses'));
        $this->assertFalse($cabinet->hasModule('hors_ligne'));
        $this->assertSame('trial', $cabinet->subscription->status);
        $this->assertSame('yearly', $cabinet->subscription->billing_cycle);

        $owner = User::query()->where('email', 'nadia@example.ma')->firstOrFail();
        $this->assertSame('titulaire', Membership::query()->where('cabinet_id', $cabinet->id)->where('user_id', $owner->id)->value('role'));
        Notification::assertSentTo($owner, ResetPassword::class);

        $acts = app(CurrentCabinet::class)->runAs($cabinet, fn () => Act::query()->pluck('code')->all());
        $this->assertContains('DET', $acts);
    }

    public function test_account_limit_of_the_plan_is_applied(): void
    {
        Notification::fake();
        $cabinet = $this->makeCabinet();
        $this->subscribe($cabinet, 'essentiel'); // 2 accounts
        $owner = $this->member('titulaire', $cabinet);
        $this->member('assistante', $cabinet);

        $this->actingAs($owner)->post('/parametres/equipe', ['name' => 'Trois', 'email' => 'trois@example.ma', 'role' => 'assistante'])
            ->assertSessionHasErrors('email');
        $this->assertSame(2, $cabinet->activeUsersCount());

        // Bigger plan: the invitation goes through.
        $cabinet->subscription->update(['plan_id' => Plan::query()->where('code', 'cabinet')->value('id')]);
        $this->actingAs($owner)->post('/parametres/equipe', ['name' => 'Trois', 'email' => 'trois@example.ma', 'role' => 'assistante'])
            ->assertSessionHasNoErrors();
        $this->assertSame(3, $cabinet->fresh()->activeUsersCount());
    }

    public function test_unpaid_cabinet_has_grace_then_becomes_read_only(): void
    {
        $cabinet = $this->makeCabinet();
        $subscription = $this->subscribe($cabinet, 'cabinet', ['current_period_end' => today()->subDays(3)]);
        $owner = $this->member('titulaire', $cabinet);
        $patient = ['last_name' => 'NOUVEAU', 'first_name' => 'Patient', 'sex' => 'F', 'birth_date' => '1990-01-01', 'phone' => '+212600000001', 'coverage_type' => 'none'];

        $this->assertSame('grace', $subscription->accessLevel());
        $this->actingAs($owner)->post('/patients', $patient)->assertRedirect();
        $this->assertSame(1, $this->inCabinet($cabinet, fn () => Patient::query()->count()));

        $subscription->update(['current_period_end' => today()->subDays(30)]);
        $this->assertSame('read_only', $subscription->fresh()->accessLevel());
        $this->actingAs($owner)->get('/patients')->assertOk();
        $this->actingAs($owner)->post('/patients', ['last_name' => 'AUTRE'] + $patient);
        $this->assertSame(1, $this->inCabinet($cabinet, fn () => Patient::query()->count()));
        // The cabinet can still export its data.
        $this->actingAs($owner)->get('/parametres/export/telecharger')->assertOk();
    }

    public function test_suspended_cabinet_keeps_only_the_export(): void
    {
        $cabinet = $this->makeCabinet();
        $this->subscribe($cabinet, 'cabinet', ['status' => 'suspended']);
        $owner = $this->member('titulaire', $cabinet);

        $this->actingAs($owner)->get('/patients')->assertRedirect('/dashboard');
        $this->actingAs($owner)->get('/dashboard')->assertOk();
        $this->actingAs($owner)->get('/parametres/export/telecharger')->assertOk();
    }

    public function test_payment_extends_the_subscription_by_one_period(): void
    {
        $admin = $this->platformAdmin();
        $cabinet = $this->makeCabinet();
        $end = CarbonImmutable::today()->addDays(5);
        $this->subscribe($cabinet, 'cabinet', ['status' => 'trial', 'current_period_end' => $end]);

        $this->actingAs($admin)->post("/plateforme/cabinets/{$cabinet->id}/paiements", [
            'amount_cents' => 50000, 'paid_on' => today()->toDateString(), 'method' => 'virement', 'reference' => 'VIR-1',
        ])->assertRedirect();

        $subscription = $cabinet->subscription()->first();
        $this->assertSame('active', $subscription->status);
        $this->assertSame($end->addDay()->addMonth()->subDay()->toDateString(), $subscription->current_period_end->toDateString());
        $this->assertSame(1, $subscription->payments()->count());
    }

    public function test_optional_module_routes_follow_the_plan(): void
    {
        $cabinet = $this->makeCabinet();
        $this->subscribe($cabinet, 'essentiel'); // no "dépenses"
        $owner = $this->member('titulaire', $cabinet);

        $this->actingAs($owner)->get('/depenses')->assertNotFound();

        $cabinet->update(['extra_modules' => ['depenses']]);
        $this->actingAs($owner)->get('/depenses')->assertOk();
    }

    public function test_platform_admin_sends_a_password_link_but_never_sets_the_password(): void
    {
        Notification::fake();
        $admin = $this->platformAdmin();
        $cabinet = $this->makeCabinet();
        $owner = $this->member('titulaire', $cabinet, ['last_login_at' => now()]);
        $other = $this->member('titulaire');

        $this->actingAs($admin)->get("/plateforme/cabinets/{$cabinet->id}")->assertOk()->assertSee($owner->email);

        $this->actingAs($admin)->post("/plateforme/cabinets/{$cabinet->id}/membres/{$owner->id}/lien-mot-de-passe")->assertRedirect();
        Notification::assertSentTo($owner, ResetPassword::class);

        $this->actingAs($admin)->post("/plateforme/cabinets/{$cabinet->id}/membres/{$other->id}/lien-mot-de-passe")->assertNotFound();
    }

    public function test_platform_address_cannot_join_a_cabinet(): void
    {
        $admin = $this->platformAdmin();
        $owner = $this->member('titulaire');

        $this->actingAs($owner)->post('/parametres/equipe', ['name' => 'X', 'email' => $admin->email, 'role' => 'assistante'])
            ->assertSessionHasErrors('email');
    }

    private function fakeGoogle(string $id, string $email, bool $verified = true): void
    {
        config(['services.google.client_id' => 'id', 'services.google.client_secret' => 'secret']);
        $googleUser = (new GoogleUser)->setRaw(['email_verified' => $verified])->map(['id' => $id, 'email' => $email, 'name' => 'Google']);
        $provider = Mockery::mock();
        $provider->shouldReceive('user')->andReturn($googleUser);
        Socialite::shouldReceive('driver')->with('google')->andReturn($provider);
    }

    public function test_google_sign_in_links_an_existing_account(): void
    {
        $owner = $this->member('titulaire', null, ['email' => 'dr@example.ma']);

        $this->fakeGoogle('g-123', 'dr@example.ma');
        $this->get('/auth/google/callback')->assertRedirect('/dashboard');
        $this->assertAuthenticatedAs($owner);
        $this->assertSame('g-123', $owner->fresh()->google_id);
    }

    public function test_google_sign_in_never_creates_an_account(): void
    {
        $this->fakeGoogle('g-999', 'inconnu@example.ma');
        $this->get('/auth/google/callback')->assertRedirect('/login');
        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['email' => 'inconnu@example.ma']);
    }

    public function test_google_sign_in_refuses_an_unverified_address(): void
    {
        $this->member('titulaire', null, ['email' => 'dr@example.ma']);

        $this->fakeGoogle('g-123', 'dr@example.ma', verified: false);
        $this->get('/auth/google/callback')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_google_button_is_hidden_without_configuration(): void
    {
        config(['services.google.client_id' => null]);
        $this->get('/auth/google')->assertNotFound();
    }
}
