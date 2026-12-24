<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\DemoAccounts;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

/**
 * Secures the demo accounts already in a database: new password (or deactivation),
 * two-factor and Google link removed, open sessions closed.
 */
class DemoPasswordsCommand extends Command
{
    protected $signature = 'gesdoc:demo-passwords {--disable : Désactive les comptes de démonstration}';

    protected $description = 'Change le mot de passe des comptes de démonstration (*@gesdoc.test) ou les désactive';

    public function handle(DemoAccounts $demo): int
    {
        $users = User::query()->where('email', 'like', '%'.DemoAccounts::DOMAIN)->get();
        if ($users->isEmpty()) {
            $this->info('Aucun compte de démonstration.');

            return self::SUCCESS;
        }

        $disable = (bool) $this->option('disable');
        foreach ($users as $user) {
            $user->forceFill([
                'password' => $disable ? Str::password(32) : $demo->password(),
                'is_active' => ! $disable,
                'remember_token' => Str::random(60),
                'two_factor_secret' => null,
                'two_factor_recovery_codes' => null,
                'two_factor_confirmed_at' => null,
                'google_id' => null,
            ])->save();
            $this->line(($disable ? 'Désactivé : ' : 'Sécurisé : ').$user->email);
        }

        // A new password does not end a session already open.
        if (config('session.driver') === 'database') {
            DB::table(config('session.table', 'sessions'))->whereIn('user_id', $users->modelKeys())->delete();
        } elseif (config('session.driver') === 'file') {
            // Session files do not say whose they are: everyone signs in again.
            foreach (File::files(config('session.files')) as $file) {
                File::delete($file->getPathname());
            }
        }

        if (! $disable && $demo->generated()) {
            $this->warn('Nouveau mot de passe (affiché une seule fois) : '.$demo->password());
        }

        return self::SUCCESS;
    }
}
