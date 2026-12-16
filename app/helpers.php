<?php

use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;

if (! function_exists('mad')) {
    /** RG-FA-06 / EX-UX-06: amounts in cents, shown in MAD with a decimal comma. */
    function mad(int|float|null $cents): string
    {
        return number_format(((int) $cents) / 100, 2, ',', ' ').' MAD';
    }
}

if (! function_exists('local_dt')) {
    /** RG-AG-06: stored in UTC, shown in the cabinet's time zone. */
    function local_dt($date, string $format = 'd/m/Y H:i', string $tz = 'Africa/Casablanca'): string
    {
        return $date ? CarbonImmutable::parse($date)->setTimezone($tz)->format($format) : '';
    }
}

if (! function_exists('parse_local')) {
    /**
     * Parse a date-time typed in the cabinet's time zone ("2026-12-14T09:30") and return it in UTC.
     * A string that carries its own offset ("...Z", "+01:00") keeps it.
     */
    function parse_local(string $value): CarbonImmutable
    {
        $tz = app(CurrentCabinet::class)->cabinet()?->timezone ?? 'Africa/Casablanca';

        return CarbonImmutable::parse($value, $tz)->utc();
    }
}
