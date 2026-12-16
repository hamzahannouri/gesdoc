<?php

namespace App\Http\Middleware;

use App\Support\CurrentCabinet;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * Applies the subscription of the current cabinet:
 *  - read_only (unpaid after the grace days, or cancelled): screens open, nothing can be saved;
 *  - suspended: only the dashboard, the data export and the user's own account stay open.
 * In both cases the cabinet can always export its data (it owns it).
 */
class EnsureSubscriptionAccess
{
    /** Always allowed, whatever the subscription. */
    private const ALWAYS = [
        'logout', 'locale.update', 'security.*', 'two-factor.*', 'password.*', 'user-password.*',
        'profile.*', 'appearance.*', 'cabinets.switch',
    ];

    private const SUSPENDED_ALLOWED = ['dashboard', 'cabinet-settings.export', 'cabinet-settings.index'];

    public function handle(Request $request, Closure $next): Response
    {
        $cabinet = app(CurrentCabinet::class)->cabinet();
        if (! $cabinet || $request->routeIs(...self::ALWAYS)) {
            return $next($request);
        }

        $level = $cabinet->accessLevel();

        if ($level === 'suspended' && ! $request->routeIs(...self::SUSPENDED_ALLOWED)) {
            return $this->refuse($request, __('L\'abonnement du cabinet est suspendu. Seul l\'export des données reste disponible.'), toDashboard: true);
        }

        if (in_array($level, ['read_only', 'suspended'], true) && ! $request->isMethodSafe()) {
            return $this->refuse($request, __('L\'abonnement du cabinet n\'est pas à jour : consultation seule, aucune modification possible.'));
        }

        return $next($request);
    }

    private function refuse(Request $request, string $message, bool $toDashboard = false): Response
    {
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['message' => $message], 402);
        }
        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return $toDashboard ? redirect()->route('dashboard') : back();
    }
}
