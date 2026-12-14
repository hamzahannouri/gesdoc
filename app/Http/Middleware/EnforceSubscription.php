<?php

namespace App\Http\Middleware;

use App\Support\CurrentCabinet;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * RG-SP-01 and RG-SP-02: a cabinet whose trial or subscription has ended can still read and
 * export its data but not change it; a suspended or closed cabinet only reaches its subscription page.
 */
class EnforceSubscription
{
    /** Always reachable: paying, leaving, the user's own account and the data export. */
    private const ALWAYS = [
        'subscription.*', 'logout', 'locale.update', 'cabinets.switch', 'cabinet-settings.export',
        'profile.*', 'security.*', 'user-password.*', 'appearance.*', 'two-factor.*', 'password.*',
    ];

    public function __construct(private CurrentCabinet $current) {}

    public function handle(Request $request, Closure $next): Response
    {
        $cabinet = $this->current->cabinet();
        if (! $cabinet || ! $cabinet->isReadOnly() || $request->routeIs(...self::ALWAYS) || $request->routeIs('console.*')) {
            return $next($request);
        }

        if (in_array($cabinet->status, ['suspended', 'closed'], true)) {
            if ($request->expectsJson() && ! $request->header('X-Inertia')) {
                return response()->json(['message' => __('Le compte du cabinet est suspendu.')], 423);
            }

            return redirect()->route('subscription.index');
        }

        if (! $request->isMethodSafe()) {
            $message = $cabinet->status === 'cancelled'
                ? __('L\'abonnement est terminé : les données restent consultables et exportables, mais plus modifiables.')
                : __('Le cabinet est en lecture seule : choisissez une formule pour continuer à travailler.');
            if ($request->expectsJson() && ! $request->header('X-Inertia')) {
                return response()->json(['message' => $message], 423);
            }
            Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

            return back(303);
        }

        return $next($request);
    }
}
