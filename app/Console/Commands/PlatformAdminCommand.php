<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

/**
 * Creates (or promotes) a platform admin. A platform admin cannot be a member of a cabinet,
 * so that the account that manages subscriptions never reaches patient data.
 */
class PlatformAdminCommand extends Command
{
    protected $signature = 'gesdoc:platform-admin {email} {--name=Administrateur GesDoc}';

    protected $description = 'Crée un compte administrateur de la plateforme et envoie le lien pour choisir le mot de passe';

    public function handle(): int
    {
        $email = mb_strtolower((string) $this->argument('email'));
        $user = User::query()->where('email', $email)->first();

        if ($user && $user->memberships()->exists()) {
            $this->error('Ce compte est membre d\'un cabinet. Utilisez une autre adresse pour la plateforme.');

            return self::FAILURE;
        }

        $user ??= User::create([
            'name' => (string) $this->option('name'),
            'email' => $email,
            'password' => Str::password(32),
            'locale' => 'fr',
        ]);
        $user->forceFill(['is_super_admin' => true, 'email_verified_at' => $user->email_verified_at ?? now()])->save();

        $status = Password::sendResetLink(['email' => $email]);
        $this->info("Administrateur de la plateforme : {$email}");
        $this->line($status === Password::RESET_LINK_SENT
            ? 'Lien pour choisir le mot de passe envoyé par e-mail.'
            : 'Lien non envoyé ('.$status.'). Utilisez « Mot de passe oublié » sur la page de connexion.');

        return self::SUCCESS;
    }
}
