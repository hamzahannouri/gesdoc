<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Socialite\Facades\Socialite;
use Symfony\Component\HttpFoundation\RedirectResponse as SymfonyRedirect;
use Throwable;

/**
 * "Se connecter avec Google" for accounts that already exist. Nobody can create an
 * account this way: the cabinet (or the platform) must have invited the address first.
 * Two-factor authentication still applies after Google.
 */
class GoogleAuthController extends Controller
{
    public static function enabled(): bool
    {
        return filled(config('services.google.client_id')) && filled(config('services.google.client_secret'));
    }

    public function redirect(): SymfonyRedirect
    {
        abort_unless(self::enabled(), 404);

        // Default Google scopes: openid, profile, email.
        return Socialite::driver('google')->redirect();
    }

    public function callback(Request $request): RedirectResponse
    {
        abort_unless(self::enabled(), 404);

        try {
            $google = Socialite::driver('google')->user();
        } catch (Throwable) {
            return $this->fail(__('La connexion avec Google a échoué. Réessayez.'));
        }

        $email = mb_strtolower((string) $google->getEmail());
        if ($email === '' || ! ($google->user['email_verified'] ?? false)) {
            return $this->fail(__('Adresse Google non vérifiée.'));
        }

        $user = User::query()->where('google_id', $google->getId())->first()
            ?? User::query()->where('email', $email)->first();

        if (! $user || ! $user->is_active) {
            return $this->fail(__('Aucun compte GesDoc n\'est associé à :e. Demandez une invitation au médecin titulaire.', ['e' => $email]));
        }
        if ($user->google_id && $user->google_id !== $google->getId()) {
            return $this->fail(__('Ce compte est lié à un autre compte Google.'));
        }
        if (! $user->google_id) {
            $user->forceFill(['google_id' => $google->getId()])->save();
        }

        // Same path as a password sign-in: the 2FA challenge comes next when it is on.
        if ($user->hasEnabledTwoFactorAuthentication()) {
            $request->session()->put(['login.id' => $user->getKey(), 'login.remember' => false]);

            return redirect()->route('two-factor.login');
        }

        Auth::login($user);
        $request->session()->regenerate();

        return redirect()->intended('/dashboard');
    }

    private function fail(string $message): RedirectResponse
    {
        return redirect()->route('login')->with('status', $message);
    }
}
