<?php

namespace Database\Seeders;

use App\Models\User;
use App\Support\DemoAccounts;
use Illuminate\Database\Seeder;

/**
 * Demo platform admin: plateforme@gesdoc.test. It only creates this one account and never
 * touches cabinet data. An existing account keeps its password (see gesdoc:demo-passwords).
 * A platform admin is never a member of a cabinet, so it never sees patient data.
 *
 *   php artisan db:seed --class=PlatformAdminSeeder --force
 */
class PlatformAdminSeeder extends Seeder
{
    public const EMAIL = 'plateforme@gesdoc.test';

    public function run(DemoAccounts $demo): void
    {
        $admin = User::query()->where('email', self::EMAIL)->first();

        if ($admin?->memberships()->exists()) {
            $this->command?->error(self::EMAIL.' est membre d\'un cabinet : compte non modifié.');

            return;
        }

        $created = $admin === null;
        $admin ??= User::create([
            'name' => 'Plateforme GesDoc',
            'email' => self::EMAIL,
            'password' => $demo->password(), // hashed by the User model cast
            'locale' => 'fr',
            'is_active' => true,
        ]);
        $admin->forceFill([
            'is_super_admin' => true,
            'email_verified_at' => $admin->email_verified_at ?? now(),
        ])->save();

        $this->command?->info('Administrateur de la plateforme prêt : '.self::EMAIL);
        if ($created && $demo->generated()) {
            $this->command?->warn('Mot de passe (affiché une seule fois) : '.$demo->password());
        }
    }
}
