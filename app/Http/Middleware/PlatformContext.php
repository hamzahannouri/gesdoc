<?php

namespace App\Http\Middleware;

use App\Support\CurrentCabinet;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The console works across cabinets (RG-SP-03 keeps every other screen to one cabinet).
 * Console screens show accounts and figures only, never patients or medical data.
 */
class PlatformContext
{
    public function __construct(private CurrentCabinet $current) {}

    public function handle(Request $request, Closure $next): Response
    {
        $this->current->clear();

        return $next($request);
    }
}
