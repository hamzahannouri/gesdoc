import { usePage } from '@inertiajs/react';

export const STATE_LABELS: Record<string, string> = {
    paid: 'Payé',
    trial: 'Essai',
    unpaid: 'Impayé',
    suspended: 'Suspendu',
    cancelled: 'Résilié',
    none: 'Sans abonnement',
};

export const STATE_COLORS: Record<string, string> = {
    paid: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
    trial: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
    unpaid: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100',
    suspended: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
    cancelled:
        'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
    none: 'bg-muted text-muted-foreground',
};

export const STATUS_LABELS: Record<string, string> = {
    trial: 'Essai',
    active: 'Actif',
    suspended: 'Suspendu',
    cancelled: 'Résilié',
};

export const CYCLE_LABELS: Record<string, string> = {
    monthly: 'Mensuel',
    yearly: 'Annuel',
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
    virement: 'Virement',
    especes: 'Espèces',
    cheque: 'Chèque',
    carte: 'Carte',
};

export function bytes(n: number | null | undefined): string {
    if (n === null || n === undefined) {
        return '—';
    }
    const units = ['o', 'Ko', 'Mo', 'Go', 'To'];
    let v = n;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
        v /= 1024;
        i++;
    }

    return `${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: i === 0 ? 0 : 1 }).format(v)} ${units[i]}`;
}

/** Dates without time (YYYY-MM-DD) shown as DD/MM/YYYY. */
export function day(iso: string | null | undefined): string {
    if (!iso) {
        return '—';
    }
    const [y, m, d] = iso.slice(0, 10).split('-');

    return `${d}/${m}/${y}`;
}

export function useIsPlatformAdmin(): boolean {
    const { auth } = usePage().props;

    return Boolean(auth?.user?.is_super_admin);
}

export function useHasModule() {
    const { cabinet } = usePage().props;
    const modules = cabinet?.modules ?? [];

    return (module: string) => modules.includes(module);
}
