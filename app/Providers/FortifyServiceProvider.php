<?php

namespace App\Providers;

use App\Actions\Fortify\ResetUserPassword;
use App\Http\Controllers\Auth\GoogleAuthController;
use App\Http\Controllers\BrandingController;
use App\Http\Responses\LogoutResponse;
use App\Models\Cabinet;
use App\Models\User;
use App\Services\Audit;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Laravel\Fortify\Contracts\LogoutResponse as LogoutResponseContract;
use Laravel\Fortify\Features;
use Laravel\Fortify\Fortify;

class FortifyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        Fortify::resetUserPasswordsUsing(ResetUserPassword::class);
        // Bound in boot() so it wins over Fortify's own default binding.
        $this->app->singleton(LogoutResponseContract::class, LogoutResponse::class);

        // A deactivated user can no longer sign in (RG-ACC-05).
        Fortify::authenticateUsing(function (Request $request) {
            $user = User::where('email', Str::lower((string) $request->input('email')))->first();

            if ($user && $user->is_active && Hash::check((string) $request->input('password'), $user->password)) {
                return $user;
            }

            return null;
        });

        $this->configureViews();
        $this->configureRateLimiting();
        $this->configureAuditEvents();
    }

    private function configureViews(): void
    {
        Fortify::loginView(function (Request $request) {
            // The generic page is not tied to a cabinet; /c/{slug} is.
            $request->session()->forget(BrandingController::SESSION_KEY);

            return Inertia::render('auth/login', [
                'canResetPassword' => Features::enabled(Features::resetPasswords()),
                'googleEnabled' => GoogleAuthController::enabled(),
                'status' => $request->session()->get('status'),
            ]);
        });

        Fortify::resetPasswordView(fn (Request $request) => Inertia::render('auth/reset-password', [
            'email' => $request->email,
            'token' => $request->route('token'),
            'passwordRules' => Password::defaults()->toPasswordRulesString(),
        ]));

        Fortify::requestPasswordResetLinkView(fn (Request $request) => Inertia::render('auth/forgot-password', [
            'status' => $request->session()->get('status'),
        ]));

        Fortify::twoFactorChallengeView(fn () => Inertia::render('auth/two-factor-challenge'));

        Fortify::confirmPasswordView(fn () => Inertia::render('auth/confirm-password'));
    }

    /**
     * RG-UP-02: account locked 15 minutes after 5 failed sign-ins.
     */
    private function configureRateLimiting(): void
    {
        RateLimiter::for('two-factor', function (Request $request) {
            return Limit::perMinutes(15, 5)->by((string) $request->session()->get('login.id'));
        });

        RateLimiter::for('login', function (Request $request) {
            $throttleKey = Str::transliterate(Str::lower((string) $request->input(Fortify::username())).'|'.$request->ip());

            return Limit::perMinutes(15, 5)->by($throttleKey);
        });
    }

    private function configureAuditEvents(): void
    {
        Event::listen(Login::class, function (Login $event) {
            $user = $event->user;
            $attributes = ['last_login_at' => now()];
            // Signed in from a cabinet's own page: open that cabinet if the user belongs to it.
            $cabinetId = session(BrandingController::SESSION_KEY);
            if ($user instanceof User && is_int($cabinetId) && $user->membershipFor($cabinetId)) {
                $attributes['current_cabinet_id'] = $cabinetId;
            }
            $user->forceFill($attributes)->saveQuietly();
            Audit::log('auth.login', $event->user, cabinetId: $event->user->current_cabinet_id);
        });
        Event::listen(Logout::class, function (Logout $event) {
            if ($event->user instanceof User && $event->user->current_cabinet_id) {
                $slug = Cabinet::query()->whereKey($event->user->current_cabinet_id)->value('slug');
                request()->attributes->set(LogoutResponse::ATTRIBUTE, $slug);
            }
            if ($event->user) {
                Audit::log('auth.logout', $event->user, cabinetId: $event->user->current_cabinet_id);
            }
        });
        Event::listen(Failed::class, function (Failed $event) {
            if ($event->user) {
                Audit::log('auth.failed', $event->user, cabinetId: $event->user->current_cabinet_id);
            }
        });
    }
}
