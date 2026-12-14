<?php

namespace App\Http\Middleware;

use App\Support\CurrentCabinet;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/** Chapter 8.1: modules that come with the Pro plan (AMO, advanced statistics). */
class RequirePlanFeature
{
    public function __construct(private CurrentCabinet $current) {}

    public function handle(Request $request, Closure $next, string $feature): Response
    {
        $cabinet = $this->current->cabinet();
        if (! $cabinet || $cabinet->hasFeature($feature)) {
            return $next($request);
        }
        $message = __('Ce module est inclus dans la formule Pro.');
        if (($request->expectsJson() && ! $request->header('X-Inertia')) || ! $request->isMethodSafe() && ! $request->header('X-Inertia')) {
            return response()->json(['message' => $message], 402);
        }
        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return $request->isMethodSafe() && $this->current->can('settings.write')
            ? redirect()->route('subscription.index')
            : back(303);
    }
}
