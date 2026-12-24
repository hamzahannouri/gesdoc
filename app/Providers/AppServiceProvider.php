<?php

namespace App\Providers;

use App\Support\CurrentCabinet;
use App\Support\DemoAccounts;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // One random demo password per process, shared by all the seeders.
        $this->app->singleton(DemoAccounts::class);

        $this->app->singleton(CurrentCabinet::class);
    }

    public function boot(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(app()->isProduction());

        // RG-UP-01: at least 12 characters.
        Password::defaults(fn (): Password => app()->isProduction()
            ? Password::min(12)->mixedCase()->letters()->numbers()->symbols()->uncompromised()
            : Password::min(12));

        // EX-SEC-04: abilities come from the member's role in the current cabinet (matrix 3.2).
        Gate::define('platform-admin', fn ($user) => (bool) $user->is_super_admin);

        Gate::before(function ($user, string $ability) {
            if (str_contains($ability, '.')) {
                return app(CurrentCabinet::class)->can($ability) ?: null;
            }

            return null;
        });
    }
}
