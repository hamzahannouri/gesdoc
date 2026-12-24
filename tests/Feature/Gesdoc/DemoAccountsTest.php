<?php

namespace Tests\Feature\Gesdoc;

use App\Models\User;
use Database\Seeders\PlatformAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class DemoAccountsTest extends TestCase
{
    use RefreshDatabase;

    public function test_platform_admin_is_not_created_with_a_known_password(): void
    {
        config(['gesdoc.demo_password' => null]);

        $this->seed(PlatformAdminSeeder::class);

        $admin = User::query()->where('email', PlatformAdminSeeder::EMAIL)->firstOrFail();
        $this->assertTrue((bool) $admin->is_super_admin);
        $this->assertFalse(Hash::check('password', $admin->password));
    }

    public function test_command_replaces_the_password_of_demo_accounts_only(): void
    {
        config(['gesdoc.demo_password' => 'une-phrase-de-test-longue']);
        $demo = User::factory()->create(['email' => 'dr.alami@gesdoc.test']);
        $real = User::factory()->create(['email' => 'medecin@example.com']);

        $this->artisan('gesdoc:demo-passwords')->assertSuccessful();

        $this->assertTrue(Hash::check('une-phrase-de-test-longue', $demo->fresh()->password));
        $this->assertTrue(Hash::check('password', $real->fresh()->password));
    }

    public function test_command_can_disable_demo_accounts(): void
    {
        $demo = User::factory()->create(['email' => 'accueil@gesdoc.test']);

        $this->artisan('gesdoc:demo-passwords', ['--disable' => true])->assertSuccessful();

        $this->assertFalse((bool) $demo->fresh()->is_active);
        $this->assertFalse(Hash::check('password', $demo->fresh()->password));
    }
}
