<?php

use App\Http\Middleware\CabinetSessionTimeout;
use App\Http\Middleware\EnforceSubscription;
use App\Http\Middleware\EnsureTwoFactorEnabled;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\PlatformContext;
use App\Http\Middleware\RequirePlanFeature;
use App\Http\Middleware\SecurityHeaders;
use App\Http\Middleware\SetCurrentCabinet;
use App\Http\Middleware\SetLocale;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state', 'locale']);

        $middleware->web(append: [
            SetLocale::class,
            SetCurrentCabinet::class,
            CabinetSessionTimeout::class,
            EnforceSubscription::class,
            SecurityHeaders::class,
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);

        $middleware->alias(['2fa' => EnsureTwoFactorEnabled::class, 'feature' => RequirePlanFeature::class]);

        // The cabinet must be known before route-model binding, so that bound models are filtered.
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: SetCurrentCabinet::class);
        // The console looks across cabinets, so its bindings are resolved with no current cabinet.
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: PlatformContext::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
