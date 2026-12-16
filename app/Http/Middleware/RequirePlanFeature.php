<?php

namespace App\Http\Middleware;

use App\Support\CurrentCabinet;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/** Lot 2/3 features (AMO, SMS reminders, advanced statistics), switched on as modules of the cabinet. */
class RequirePlanFeature
{
    public function __construct(private CurrentCabinet $current) {}

    public function handle(Request $request, Closure $next, string $feature): Response
    {
        $cabinet = $this->current->cabinet();
        if (! $cabinet || $cabinet->hasFeature($feature)) {
            return $next($request);
        }
        $message = __('Ce module n\'est pas activé pour votre cabinet.');
        if (($request->expectsJson() && ! $request->header('X-Inertia')) || ! $request->isMethodSafe() && ! $request->header('X-Inertia')) {
            return response()->json(['message' => $message], 402);
        }
        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return $request->isMethodSafe() ? redirect()->route('dashboard') : back(303);
    }
}
