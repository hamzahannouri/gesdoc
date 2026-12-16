<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Cabinet;
use App\Models\Membership;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

/** Phase 2: per-cabinet logo, sign-in background, colour and sign-in page /c/{slug}. */
class BrandingTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_cabinet_gets_a_unique_slug(): void
    {
        $a = $this->makeCabinet('Cabinet Dr Alami');
        $b = $this->makeCabinet('Cabinet Dr Alami');
        $c = $this->makeCabinet('Plateforme');

        $this->assertSame('cabinet-dr-alami', $a->slug);
        $this->assertSame('cabinet-dr-alami-2', $b->slug);
        $this->assertSame('cabinet-plateforme', $c->slug);
        $this->assertSame(url('/c/cabinet-dr-alami/connexion'), $a->loginUrl());
    }

    public function test_cabinet_login_page_shows_only_the_cabinet_branding(): void
    {
        $cabinet = $this->makeCabinet('Cabinet Lumière');
        $cabinet->update(['brand_color' => '#123456', 'phone' => '+212600000001']);

        $this->get("/c/{$cabinet->slug}/connexion")->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('auth/login')
            ->where('brand.name', 'Cabinet Lumière')
            ->where('brand.slug', $cabinet->slug)
            ->where('brand.color', '#123456')
            ->where('brand.logo_url', null)
            ->missing('brand.phone'));

        $this->get('/c/inconnu/connexion')->assertNotFound();
        // The generic page is not tied to the last cabinet visited.
        $this->get('/login')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->where('brand', null));
    }

    public function test_signing_in_from_a_cabinet_page_opens_that_cabinet(): void
    {
        $first = $this->makeCabinet('Premier');
        $second = $this->makeCabinet('Second');
        $user = $this->member('collaborateur', $first, ['password' => 'secret-pass-123']);
        Membership::create(['cabinet_id' => $second->id, 'user_id' => $user->id, 'role' => 'collaborateur', 'is_active' => true]);

        $this->get("/c/{$second->slug}/connexion");
        $this->post('/login', ['email' => $user->email, 'password' => 'secret-pass-123'])->assertRedirect();

        $this->assertAuthenticatedAs($user);
        $this->assertSame($second->id, $user->fresh()->current_cabinet_id);
    }

    public function test_signing_in_from_another_cabinet_page_does_not_give_access_to_it(): void
    {
        $mine = $this->makeCabinet('Mon cabinet');
        $other = $this->makeCabinet('Autre cabinet');
        $user = $this->member('titulaire', $mine, ['password' => 'secret-pass-123']);

        $this->get("/c/{$other->slug}/connexion");
        $this->post('/login', ['email' => $user->email, 'password' => 'secret-pass-123']);

        $this->assertSame($mine->id, $user->fresh()->current_cabinet_id);
    }

    public function test_sign_out_goes_back_to_the_cabinet_page(): void
    {
        $cabinet = $this->makeCabinet('Retour');
        $user = $this->member('titulaire', $cabinet);

        $this->actingAs($user)->post('/logout')->assertRedirect("/c/{$cabinet->slug}/connexion");
    }

    public function test_titulaire_uploads_logo_and_background_which_are_served_publicly(): void
    {
        Storage::fake('local');
        $user = $this->member('titulaire');
        $cabinet = Cabinet::findOrFail($user->current_cabinet_id);

        $this->actingAs($user)->post('/parametres/identite', [
            'slug' => 'clinique-atlas',
            'brand_color' => '#AA0000',
            'logo' => UploadedFile::fake()->image('logo.png', 200, 80),
            'background' => UploadedFile::fake()->image('fond.jpg', 1600, 900),
        ])->assertRedirect()->assertSessionHasNoErrors();

        $cabinet->refresh();
        $this->assertSame('clinique-atlas', $cabinet->slug);
        $this->assertSame('#aa0000', $cabinet->brand_color);
        Storage::disk('local')->assertExists($cabinet->logo_path);
        Storage::disk('local')->assertExists($cabinet->login_background_path);
        $this->assertStringStartsWith("cabinets/{$cabinet->id}/branding/", $cabinet->logo_path);

        auth()->logout();
        $this->get('/c/clinique-atlas/logo')->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->get('/c/clinique-atlas/fond')->assertOk();
        $this->get('/c/clinique-atlas/connexion')->assertInertia(fn (AssertableInertia $page) => $page
            ->where('brand.logo_url', $cabinet->logoUrl())
            ->where('brand.background_url', $cabinet->backgroundUrl()));

        // Removing the logo deletes the file.
        $old = $cabinet->logo_path;
        $this->actingAs($user)->post('/parametres/identite', ['slug' => 'clinique-atlas', 'remove_logo' => true])->assertRedirect()->assertSessionHasNoErrors();
        Storage::disk('local')->assertMissing($old);
        $this->assertNull($cabinet->fresh()->logo_path);
        $this->get('/c/clinique-atlas/logo')->assertNotFound();
    }

    public function test_branding_input_is_validated(): void
    {
        Storage::fake('local');
        $this->makeCabinet('Déjà pris')->update(['slug' => 'deja-pris']);
        $user = $this->member('titulaire');

        $this->actingAs($user)->post('/parametres/identite', [
            'slug' => 'Pas Valide!',
            'brand_color' => 'rouge',
            'logo' => UploadedFile::fake()->createWithContent('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
        ])->assertSessionHasErrors(['slug', 'brand_color', 'logo']);

        $this->actingAs($user)->post('/parametres/identite', ['slug' => 'deja-pris'])->assertSessionHasErrors('slug');
        $this->actingAs($user)->post('/parametres/identite', ['slug' => 'plateforme'])->assertSessionHasErrors('slug');
        $this->actingAs($user)->post('/parametres/identite', [
            'slug' => 'gros-fichier',
            'background' => UploadedFile::fake()->image('fond.jpg')->size(5000),
        ])->assertSessionHasErrors('background');
    }

    public function test_assistant_cannot_change_the_branding(): void
    {
        $assistant = $this->member('assistante');

        $this->actingAs($assistant)->post('/parametres/identite', ['slug' => 'pirate'])->assertForbidden();
    }

    public function test_cabinet_logo_is_shared_with_the_app_and_printed_documents(): void
    {
        Storage::fake('local');
        $user = $this->member('titulaire');
        $this->actingAs($user)->post('/parametres/identite', [
            'slug' => 'logo-partout',
            'logo' => UploadedFile::fake()->image('logo.png'),
        ]);
        $cabinet = Cabinet::findOrFail($user->current_cabinet_id);

        $this->actingAs($user)->get('/dashboard')->assertInertia(fn (AssertableInertia $page) => $page
            ->where('cabinet_branding.logo_url', $cabinet->logoUrl()));
        $this->actingAs($user)->get('/agenda/print')->assertOk()->assertSee($cabinet->logoUrl(), false);
    }

    public function test_platform_admin_sees_the_cabinet_login_address(): void
    {
        $admin = User::factory()->create();
        $admin->forceFill(['is_super_admin' => true])->save();
        $cabinet = $this->makeCabinet('Adresse');

        $this->actingAs($admin)->get("/plateforme/cabinets/{$cabinet->id}")->assertInertia(fn (AssertableInertia $page) => $page
            ->where('cabinet.login_url', $cabinet->loginUrl()));
    }
}
