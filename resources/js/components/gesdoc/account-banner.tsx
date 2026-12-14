import { Link, usePage } from '@inertiajs/react';
import { Info, Lock, Wrench, X } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/hooks/use-can';
import { formatDate, formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n';

const DISMISSED = 'gesdoc.announcements.dismissed';

/** SP-08 and RG-SP-01: platform announcements and the state of the cabinet's subscription. */
export function AccountBanner() {
    const t = useT();
    const can = useCan();
    const { cabinet, announcements = [] } = usePage().props;
    const [dismissed, setDismissed] = useState<number[]>(() => {
        try {
            return JSON.parse(localStorage.getItem(DISMISSED) ?? '[]');
        } catch {
            return [];
        }
    });
    const tz = cabinet?.timezone ?? 'Africa/Casablanca';
    const visible = announcements.filter((a) => !dismissed.includes(a.id));
    const manage = can('settings.write');

    const dismiss = (id: number) => {
        const next = [...dismissed, id].slice(-50);
        setDismissed(next);
        localStorage.setItem(DISMISSED, JSON.stringify(next));
    };

    let account: { tone: 'info' | 'warn' | 'danger'; text: string } | null =
        null;
    if (cabinet?.status === 'trial' && cabinet.trial_ends_at) {
        const days = Math.max(
            0,
            Math.ceil(
                (new Date(cabinet.trial_ends_at).getTime() - Date.now()) /
                    86_400_000,
            ),
        );
        account = {
            tone: days <= 3 ? 'warn' : 'info',
            text: t("Essai gratuit : il reste :n jour(s), jusqu'au :d.", {
                n: days,
                d: formatDate(cabinet.trial_ends_at, tz),
            }),
        };
    } else if (cabinet?.status === 'read_only') {
        account = {
            tone: 'danger',
            text: t(
                'Le cabinet est en lecture seule : les données restent consultables, mais plus modifiables.',
            ),
        };
    } else if (cabinet?.status === 'cancelled') {
        account = {
            tone: 'warn',
            text: t(
                'Abonnement terminé : exportez vos données depuis les paramètres du cabinet.',
            ),
        };
    } else if (
        cabinet?.status === 'active' &&
        cabinet.cancelled_at &&
        cabinet.period_ends_at
    ) {
        account = {
            tone: 'info',
            text: t("Abonnement résilié : il reste actif jusqu'au :d.", {
                d: formatDate(cabinet.period_ends_at, tz),
            }),
        };
    }

    if (!account && visible.length === 0) {
        return null;
    }
    const tones = {
        info: 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-100',
        warn: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100',
        danger: 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100',
    };

    return (
        <div className="grid gap-2 px-4 pt-2 print:hidden" role="status">
            {visible.map((a) => (
                <div
                    key={a.id}
                    className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${tones[a.level === 'maintenance' ? 'warn' : 'info']}`}
                >
                    {a.level === 'maintenance' ? (
                        <Wrench className="mt-0.5 size-4 shrink-0" />
                    ) : (
                        <Info className="mt-0.5 size-4 shrink-0" />
                    )}
                    <p className="flex-1">
                        {a.message}
                        {a.level === 'maintenance' && a.ends_at && (
                            <span className="text-xs opacity-80">
                                {' '}
                                ·{' '}
                                {t('du :a au :b', {
                                    a: formatDateTime(a.starts_at, tz),
                                    b: formatDateTime(a.ends_at, tz),
                                })}
                            </span>
                        )}
                    </p>
                    <button
                        type="button"
                        onClick={() => dismiss(a.id)}
                        aria-label={t('Masquer')}
                        className="opacity-70 hover:opacity-100"
                    >
                        <X className="size-4" />
                    </button>
                </div>
            ))}
            {account && (
                <div
                    className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm ${tones[account.tone]}`}
                >
                    {account.tone === 'danger' ? (
                        <Lock className="size-4 shrink-0" />
                    ) : (
                        <Info className="size-4 shrink-0" />
                    )}
                    <p className="flex-1">{account.text}</p>
                    <Link
                        href="/abonnement"
                        className="font-medium underline underline-offset-2"
                    >
                        {manage
                            ? t('Choisir une formule')
                            : t("Voir l'abonnement")}
                    </Link>
                </div>
            )}
        </div>
    );
}
