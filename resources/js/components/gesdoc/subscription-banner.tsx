import { usePage } from '@inertiajs/react';
import { AlertTriangle, Info, Lock } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { day } from '@/lib/platform';

/** Shown to every member when the subscription is unpaid, read-only or suspended. */
export function SubscriptionBanner() {
    const t = useT();
    const { subscription } = usePage().props;
    if (!subscription) {
        return null;
    }

    const { access, status, period_end, grace_ends_on, plan } = subscription;
    let message: string | null = null;
    let tone =
        'border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100';
    let Icon = AlertTriangle;

    if (access === 'grace') {
        message = t(
            "L'abonnement a expiré le :d. Réglez-le avant le :g pour garder l'accès complet.",
            { d: day(period_end), g: day(grace_ends_on) },
        );
    } else if (access === 'read_only') {
        message = t(
            'Abonnement non réglé : le cabinet est en consultation seule. Vos données restent lisibles et exportables.',
        );
        Icon = Lock;
    } else if (access === 'suspended') {
        message = t(
            "Abonnement suspendu. Seul l'export des données reste disponible. Contactez GesDoc.",
        );
        tone =
            'border-red-300 bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-100';
        Icon = Lock;
    } else if (status === 'trial' && plan) {
        message = t("Période d'essai jusqu'au :d.", { d: day(period_end) });
        tone = 'bg-muted/50';
        Icon = Info;
    }

    if (!message) {
        return null;
    }

    return (
        <div
            className={`mx-4 mt-3 flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${tone}`}
        >
            <Icon className="size-4 shrink-0" />
            {message}
        </div>
    );
}
