<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Demo platform admin: plateforme@gesdoc.test / password.
 *
 * Idempotent: safe to run again on a live database. It only creates or updates this one
 * account and never touches cabinet data. A platform admin is never a member of a cabinet,
 * so it sees subscriptions only, never patient data.
 *
 *   php artisan db:seed --class=PlatformAdminSeeder --force
 */
class PlatformAdminSeeder extends Seeder
{
    public const EMAIL = 'plateforme@gesdoc.test';

    public function run(): void
    {
        $existing = User::query()->where('email', self::EMAIL)->first();

        if ($existing && $existing->memberships()->exists()) {
            $this->command?->error(self::EMAIL.' est membre d\'un cabinet : compte non modifié.');

            return;
        }

        $admin = User::updateOrCreate(
            ['email' => self::EMAIL],
            [
                'name' => 'Plateforme GesDoc',
                'password' => 'password', // hashed by the User model cast
                'locale' => 'fr',
                'is_active' => true,
                'current_cabinet_id' => null,
            ],
        );

        $admin->forceFill([
            'is_super_admin' => true,
            'email_verified_at' => $admin->email_verified_at ?? now(),
        ])->save();

        $this->command?->info('Administrateur de la plateforme prêt : '.self::EMAIL);
    }
}
