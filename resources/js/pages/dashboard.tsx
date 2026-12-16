import { Head, Link, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarDays,
    Clock3,
    Info,
    Stethoscope,
    Users,
    Wallet,
} from 'lucide-react';
import {
    Empty,
    PageHeader,
    Panel,
    StatusPill,
} from '@/components/gesdoc/fields';
import { useCan } from '@/hooks/use-can';
import { formatDate, formatTime, money, useTimezone } from '@/lib/format';
import { METHOD_LABELS, STATUS_LABELS, useT } from '@/lib/i18n';
import { CYCLE_LABELS, day } from '@/lib/platform';

type Props = {
    appointments: {
        id: number;
        starts_at: string;
        status: string;
        reason: string | null;
        patient: {
            id: number;
            full_name: string;
            file_number: string;
            phone: string | null;
        } | null;
        doctor: string | null;
        type: { name: string; color: string } | null;
    }[];
    counts: Record<string, number>;
    cashToday: Record<string, number> | null;
    alerts: {
        type: 'info' | 'warning';
        message: string;
        count?: number;
        href?: string;
    }[];
};

export default function Dashboard({
    appointments,
    counts,
    cashToday,
    alerts,
}: Props) {
    const t = useT();
    const tz = useTimezone();
    const can = useCan();
    const { auth, subscription } = usePage().props;

    const tiles = [
        {
            label: t('Rendez-vous du jour'),
            value: counts.total,
            icon: CalendarDays,
            href: '/agenda',
        },
        {
            label: t('En attente'),
            value: counts.waiting,
            icon: Clock3,
            href: '/salle-attente',
        },
        {
            label: t('En consultation'),
            value: counts.in_consultation,
            icon: Stethoscope,
            href: '/salle-attente',
        },
        {
            label: t('À encaisser'),
            value: counts.to_pay,
            icon: Wallet,
            href: can('billing.read') ? '/caisse' : '/salle-attente',
        },
        {
            label: t('Absents'),
            value: counts.no_show,
            icon: Users,
            href: '/agenda',
        },
    ];

    return (
        <>
            <Head title={t('Tableau de bord')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Bonjour :name', {
                        name: auth.user?.display_name ?? auth.user?.name ?? '',
                    })}
                    subtitle={`${formatDate(new Date().toISOString(), tz, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${t(auth.role_label ?? '')}`}
                />

                {alerts.length > 0 && (
                    <div className="grid gap-2">
                        {alerts.map((a, i) => (
                            <div
                                key={i}
                                className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${a.type === 'warning' ? 'border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100' : 'bg-muted/50'}`}
                            >
                                {a.type === 'warning' ? (
                                    <AlertTriangle className="size-4" />
                                ) : (
                                    <Info className="size-4" />
                                )}
                                {a.href ? (
                                    <Link
                                        href={a.href}
                                        className="underline-offset-2 hover:underline"
                                    >
                                        {t(a.message, { count: a.count ?? 0 })}
                                    </Link>
                                ) : (
                                    t(a.message, { count: a.count ?? 0 })
                                )}
                            </div>
                        ))}
                    </div>
                )}

                <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                    {tiles.map((tile) => (
                        <Link
                            key={tile.label}
                            href={tile.href}
                            className="rounded-xl border bg-card p-4 shadow-xs hover:bg-accent/50"
                        >
                            <tile.icon className="mb-2 size-5 text-primary" />
                            <div className="text-2xl font-semibold">
                                {tile.value ?? 0}
                            </div>
                            <div className="text-xs text-muted-foreground">
                                {tile.label}
                            </div>
                        </Link>
                    ))}
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Panel
                        title={t('Rendez-vous du jour')}
                        className="lg:col-span-2"
                        actions={
                            <Link
                                href="/agenda"
                                className="text-sm text-primary"
                            >
                                {t("Ouvrir l'agenda")}
                            </Link>
                        }
                    >
                        {appointments.length === 0 ? (
                            <Empty>{t("Aucun rendez-vous aujourd'hui.")}</Empty>
                        ) : (
                            <ul className="divide-y">
                                {appointments.map((a) => (
                                    <li
                                        key={a.id}
                                        className="flex items-center gap-3 py-2 text-sm"
                                    >
                                        <span className="w-12 font-mono">
                                            {formatTime(a.starts_at, tz)}
                                        </span>
                                        <span
                                            className="size-2.5 shrink-0 rounded-full"
                                            style={{
                                                background:
                                                    a.type?.color ?? '#94a3b8',
                                            }}
                                        />
                                        <div className="min-w-0 flex-1">
                                            {a.patient ? (
                                                <Link
                                                    href={`/patients/${a.patient.id}`}
                                                    className="font-medium hover:underline"
                                                >
                                                    {a.patient.full_name}
                                                </Link>
                                            ) : (
                                                '—'
                                            )}
                                            <div className="truncate text-xs text-muted-foreground">
                                                {a.type?.name} · {a.doctor}
                                            </div>
                                        </div>
                                        <StatusPill
                                            status={a.status}
                                            label={t(
                                                STATUS_LABELS[a.status] ??
                                                    a.status,
                                            )}
                                        />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>

                    {cashToday && (
                        <Panel
                            title={
                                can('billing.read')
                                    ? t('Encaissements du jour')
                                    : t('Mes encaissements du jour')
                            }
                            actions={
                                can('billing.read') ? (
                                    <Link
                                        href="/caisse"
                                        className="text-sm text-primary"
                                    >
                                        {t('Caisse')}
                                    </Link>
                                ) : (
                                    <Link
                                        href="/statistiques"
                                        className="text-sm text-primary"
                                    >
                                        {t('Mes statistiques')}
                                    </Link>
                                )
                            }
                        >
                            <ul className="space-y-1 text-sm">
                                {Object.entries(METHOD_LABELS).map(
                                    ([k, label]) => (
                                        <li
                                            key={k}
                                            className="flex justify-between"
                                        >
                                            <span>{t(label)}</span>
                                            <span className="font-mono">
                                                {money(
                                                    Number(cashToday[k] ?? 0),
                                                )}
                                            </span>
                                        </li>
                                    ),
                                )}
                                <li className="flex justify-between border-t pt-1 font-semibold">
                                    <span>{t('Total')}</span>
                                    <span className="font-mono">
                                        {money(
                                            Object.values(cashToday).reduce(
                                                (s, v) => s + Number(v),
                                                0,
                                            ),
                                        )}
                                    </span>
                                </li>
                            </ul>
                        </Panel>
                    )}

                    {subscription?.plan && (
                        <Panel title={t('Abonnement GesDoc')}>
                            <ul className="space-y-1 text-sm">
                                <li className="flex justify-between">
                                    <span>{t('Plan')}</span>
                                    <span className="font-medium">
                                        {subscription.plan} ·{' '}
                                        {t(
                                            CYCLE_LABELS[
                                                subscription.billing_cycle ??
                                                    'monthly'
                                            ],
                                        )}
                                    </span>
                                </li>
                                <li className="flex justify-between">
                                    <span>
                                        {subscription.status === 'trial'
                                            ? t("Fin de l'essai")
                                            : t("Payé jusqu'au")}
                                    </span>
                                    <span className="font-medium">
                                        {day(subscription.period_end)}
                                    </span>
                                </li>
                                {subscription.users && (
                                    <li className="flex justify-between">
                                        <span>{t('Comptes actifs')}</span>
                                        <span className="font-medium" dir="ltr">
                                            {subscription.users.used} /{' '}
                                            {subscription.users.max ?? '∞'}
                                        </span>
                                    </li>
                                )}
                            </ul>
                        </Panel>
                    )}
                </div>
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Tableau de bord', href: '/dashboard' }],
};
