<?php

namespace App\Http\Middleware;

use App\Models\Cabinet;
use App\Support\CurrentCabinet;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves the cabinet of the request and checks the user can still work in it.
 * RG-ACC-05: a deactivated user or membership is signed out on the next request.
 */
class SetCurrentCabinet
{
    /** Routes a platform admin may open; every cabinet screen redirects to the platform. */
    public const PLATFORM_ALLOWED = [
        'platform.*', 'logout', 'security.*', 'two-factor.*', 'password.*', 'user-password.*',
        'profile.*', 'appearance.*', 'locale.update', 'verify.show', 'offline.page',
    ];

    public function __construct(private CurrentCabinet $current) {}

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user) {
            return $next($request);
        }

        if ($user->is_active === false) {
            return $this->signOut($request, __('Votre compte a été désactivé.'));
        }

        // Platform admin: outside every cabinet, no access to patient data.
        if ($user->is_super_admin) {
            $this->current->lockOut();
            if (! $request->routeIs(...self::PLATFORM_ALLOWED)) {
                return redirect()->route('platform.dashboard');
            }

            try {
                return $next($request);
            } finally {
                $this->current->clear();
            }
        }

        $membership = $user->current_cabinet_id ? $user->membershipFor($user->current_cabinet_id) : null;
        if (! $membership) {
            $membership = $user->memberships()->where('is_active', true)->orderBy('id')->first();
            if (! $membership && $user->is_super_admin && $request->is('console', 'console/*')) {
                return $next($request); // platform staff need no cabinet for the console
            }
            if (! $membership) {
                return $this->signOut($request, __('Aucun cabinet actif n\'est associé à votre compte.'));
            }
            $user->forceFill(['current_cabinet_id' => $membership->cabinet_id])->save();
        }

        $cabinet = Cabinet::query()->findOrFail($membership->cabinet_id);
        $this->current->set($cabinet, $membership);

        try {
            return $next($request);
        } finally {
            $this->current->clear();
        }
    }

    private function signOut(Request $request, string $message): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login')->with('status', $message);
    }
}
