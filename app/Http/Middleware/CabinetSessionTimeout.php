<?php

namespace App\Http\Middleware;

use App\Support\CurrentCabinet;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/** RG-UP-02: session closed after N minutes of inactivity (15 to 60, set per cabinet). */
class CabinetSessionTimeout
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()) {
            $minutes = (int) (app(CurrentCabinet::class)->cabinet()?->setting('session_timeout_minutes') ?? 30);
            $minutes = max(15, min(60, $minutes));
            $last = (int) $request->session()->get('last_activity_at', time());

            if (time() - $last > $minutes * 60) {
                Auth::guard('web')->logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();

                return redirect()->route('login')->with('status', __('Session fermée après inactivité.'));
            }

            // Background polling (waiting room) must not keep an idle session alive.
            if (! $request->headers->has('X-Background-Poll')) {
                $request->session()->put('last_activity_at', time());
            }
        }

        return $next($request);
    }
}
