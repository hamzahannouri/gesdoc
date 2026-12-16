import { usePage } from '@inertiajs/react';

export function useTimezone(): string {
    const { cabinet } = usePage().props as { cabinet?: { timezone?: string } };

    return cabinet?.timezone ?? 'Africa/Casablanca';
}

function localeTag(): string {
    return typeof document !== 'undefined' &&
        document.documentElement.lang === 'ar'
        ? 'ar-MA'
        : 'fr-MA';
}

/** Amounts are integers in centimes (RG-FA-06). */
export function money(cents: number | null | undefined): string {
    const value = (cents ?? 0) / 100;

    return (
        new Intl.NumberFormat('fr-MA', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(value) + ' MAD'
    );
}

export function toCents(value: string | number): number {
    const n =
        typeof value === 'number'
            ? value
            : parseFloat(String(value).replace(/\s/g, '').replace(',', '.'));

    return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function formatDate(
    iso: string | null | undefined,
    tz: string,
    opts: Intl.DateTimeFormatOptions = {},
): string {
    if (!iso) {
        return '';
    }

    return new Intl.DateTimeFormat(localeTag(), {
        timeZone: tz,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        ...opts,
    }).format(new Date(iso));
}

export function formatTime(iso: string | null | undefined, tz: string): string {
    if (!iso) {
        return '';
    }

    return new Intl.DateTimeFormat('fr-MA', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).format(new Date(iso));
}

export function formatDateTime(
    iso: string | null | undefined,
    tz: string,
): string {
    return iso ? `${formatDate(iso, tz)} ${formatTime(iso, tz)}` : '';
}

/** Minutes since a moment (waiting time). */
export function minutesSince(
    iso: string | null | undefined,
    now = Date.now(),
): number {
    return iso
        ? Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000))
        : 0;
}

/** "YYYY-MM-DD" of a date in the cabinet time zone. */
export function localDate(date: Date, tz: string): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
}
