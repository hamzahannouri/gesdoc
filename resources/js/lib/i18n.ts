import { usePage } from '@inertiajs/react';
import { useCallback } from 'react';

/**
 * Tiny i18n: keys are the French strings themselves. The server shares
 * lang/{locale}.json as `translations` (empty for French).
 */
export function translate(
    translations: Record<string, string> | undefined,
    key: string,
    replace: Record<string, string | number> = {},
): string {
    let text = translations?.[key] ?? key;
    for (const [k, v] of Object.entries(replace)) {
        text = text.replaceAll(`:${k}`, String(v));
    }

    return text;
}

export function useT() {
    const { translations } = usePage().props;

    return useCallback(
        (key: string, replace: Record<string, string | number> = {}) =>
            translate(translations as Record<string, string>, key, replace),
        [translations],
    );
}

export function useLocale(): { locale: 'fr' | 'ar'; dir: 'ltr' | 'rtl' } {
    const { locale, dir } = usePage().props;

    return {
        locale: (locale as 'fr' | 'ar') ?? 'fr',
        dir: (dir as 'ltr' | 'rtl') ?? 'ltr',
    };
}

export const STATUS_LABELS: Record<string, string> = {
    planned: 'Planifié',
    confirmed: 'Confirmé',
    arrived: 'Arrivé',
    in_consultation: 'En consultation',
    done: 'Terminé',
    cancelled: 'Annulé',
    no_show: 'Absent',
};

export const QUEUE_LABELS: Record<string, string> = {
    waiting: 'En attente',
    in_consultation: 'En consultation',
    to_pay: 'À encaisser',
    left: 'Parti',
};

export const METHOD_LABELS: Record<string, string> = {
    cash: 'Espèces',
    card: 'Carte bancaire',
    cheque: 'Chèque',
    transfer: 'Virement',
};

export const COVERAGE_LABELS: Record<string, string> = {
    none: 'Sans couverture',
    amo_cnss: 'AMO (CNSS)',
    cnops: 'CNOPS',
    mutuelle: 'Mutuelle',
    assurance: 'Assurance privée',
};

export const HISTORY_LABELS: Record<string, string> = {
    medical: 'Antécédents médicaux',
    surgical: 'Antécédents chirurgicaux',
    family: 'Antécédents familiaux',
    allergy: 'Allergies',
    treatment: 'Traitements en cours',
    vaccination: 'Vaccinations',
    risk: 'Facteurs de risque',
};

export const INVOICE_STATUS_LABELS: Record<string, string> = {
    unpaid: 'Impayée',
    partial: 'Partiellement payée',
    paid: 'Payée',
    cancelled: 'Annulée',
};
