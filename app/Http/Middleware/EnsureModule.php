<?php

namespace App\Http\Middleware;

use App\Support\CurrentCabinet;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** A route of an optional module answers 404 when the module is off for the cabinet. */
class EnsureModule
{
    public function handle(Request $request, Closure $next, string $module): Response
    {
        $cabinet = app(CurrentCabinet::class)->cabinet();
        abort_unless($cabinet && $cabinet->hasModule($module), 404);

        return $next($request);
    }
}
