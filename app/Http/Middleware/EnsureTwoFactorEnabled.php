<?php

namespace App\Http\Middleware;

use App\Support\CurrentCabinet;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/** RG-UP-01 / EX-SEC-03: doctors and administrators must turn on two-factor authentication. */
class EnsureTwoFactorEnabled
{
    public function handle(Request $request, Closure $next): Response
    {
        $role = app(CurrentCabinet::class)->role();
        $user = $request->user();

        $needs = ($role && $role->value !== 'assistante') || ($user?->is_super_admin && $request->is('console', 'console/*'));

        if (config('gesdoc.enforce_2fa') && $user && $needs
            && ! $user->hasEnabledTwoFactorAuthentication()
            && ! $request->routeIs('security.*', 'two-factor.*', 'password.*', 'user-password.*', 'logout', 'locale.update')) {
            Inertia::flash('toast', ['type' => 'error', 'message' => __('Activez la double authentification pour continuer.')]);

            return redirect()->route('security.edit');
        }

        return $next($request);
    }
}
