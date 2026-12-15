import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight,
    CalendarDays,
    Clock3,
    Info,
    Minus,
    Stethoscope,
    UserPlus,
    UserX,
    Users,
    Wallet,
} from 'lucide-react';
import { useState, type ComponentType, type ReactNode } from 'react';
import {
    AreaChart,
    BarList,
    ColumnChart,
    DataTable,
    SegmentedBar,
    Sparkline,
    compact,
    type Part,
} from '@/components/gesdoc/charts';
import {
    Empty,
    PageHeader,
    Panel,
    StatusPill,
} from '@/components/gesdoc/fields';
import { cn } from '@/lib/utils';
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
    analytics: Analytics;
};

type Kpi = { current: number; previous: number };
type Analytics = {
    period: 7 | 30 | 90;
    days: {
        date: string;
        consultations: number;
        no_show: number;
        revenue: number;
    }[];
    kpis: {
        revenue: Kpi | null;
        consultations: Kpi;
        new_patients: Kpi;
        no_show_rate: Kpi;
    };
    methods: Record<string, number> | null;
    types: { name: string; count: number }[];
};

const PART_COLORS: Record<string, { color: string; ink: string }> = {
    cash: { color: 'var(--viz-1)', ink: '#ffffff' },
    card: { color: 'var(--viz-2)', ink: '#ffffff' },
    cheque: { color: 'var(--viz-3)', ink: '#ffffff' },
    transfer: { color: 'var(--viz-4)', ink: '#0b0b0b' },
};

/** Whole dirhams, no decimals: 74 800 MAD. */
const mad = (cents: number) =>
    `${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 0 }).format(Math.round(cents / 100))} MAD`;
const dayLabel = (iso: string) =>
    new Intl.DateTimeFormat('fr-MA', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
    }).format(new Date(`${iso}T00:00:00Z`));

function Delta({
    kpi,
    lowerIsBetter = false,
    points = false,
}: {
    kpi: Kpi;
    lowerIsBetter?: boolean;
    points?: boolean;
}) {
    const t = useT();
    const diff = kpi.current - kpi.previous;
    if (!points && kpi.previous === 0) {
        return (
            <span className="text-xs text-muted-foreground">
                {t('Pas de comparaison')}
            </span>
        );
    }
    const value = points ? diff : (100 * diff) / kpi.previous;
    const flat = Math.abs(value) < 0.5;
    const good = flat ? null : value > 0 !== lowerIsBetter;
    const Icon = flat ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight;
    const text = `${value > 0 ? '+' : ''}${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 1 }).format(value)}${points ? ' pt' : ' %'}`;

    return (
        <span
            className={cn(
                'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium',
                good === null && 'bg-muted text-muted-foreground',
                good === true &&
                    'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
                good === false &&
                    'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
            )}
        >
            <Icon className="size-3" aria-hidden />
            {text}
        </span>
    );
}

function KpiTile({
    icon: Icon,
    label,
    value,
    delta,
    trend,
    caption,
}: {
    icon: ComponentType<{ className?: string }>;
    label: string;
    value: string;
    delta: ReactNode;
    trend?: number[];
    caption: string;
}) {
    return (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="flex size-7 items-center justify-center rounded-md bg-muted">
                    <Icon className="size-4 text-foreground" />
                </span>
                {label}
            </div>
            <div className="flex items-end justify-between gap-2">
                <div className="text-2xl font-semibold tracking-tight">
                    {value}
                </div>
                {trend && <Sparkline values={trend} />}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
                {delta}
                <span className="text-xs text-muted-foreground">{caption}</span>
            </div>
        </div>
    );
}

function Activity({ analytics }: { analytics: Analytics }) {
    const t = useT();
    const [loading, setLoading] = useState(false);
    const { period, days, kpis, methods, types } = analytics;
    const caption = t('vs :n jours précédents', { n: period });
    const setPeriod = (p: number) =>
        router.reload({
            only: ['analytics'],
            data: { period: p },
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });

    const revenuePoints = days.map((d) => ({
        key: d.date,
        label: dayLabel(d.date),
        value: d.revenue / 100,
    }));
    const consultPoints = days.map((d) => ({
        key: d.date,
        label: dayLabel(d.date),
        value: d.consultations,
    }));
    const parts: Part[] = methods
        ? Object.entries(METHOD_LABELS).map(([k, label]) => ({
              key: k,
              name: t(label),
              value: Number(methods[k] ?? 0),
              ...PART_COLORS[k],
          }))
        : [];
    const totalTypes = types.reduce((s, x) => s + x.count, 0);

    return (
        <section className="flex flex-col gap-4" aria-busy={loading}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold tracking-tight">
                        {t('Activité du cabinet')}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                        {t(
                            "Les :n derniers jours (jusqu'à hier), comparés aux :n jours précédents.",
                            { n: period },
                        )}
                    </p>
                </div>
                <div
                    className="inline-flex rounded-lg border bg-muted/40 p-0.5"
                    role="group"
                    aria-label={t('Période')}
                >
                    {[7, 30, 90].map((p) => (
                        <button
                            key={p}
                            type="button"
                            onClick={() => setPeriod(p)}
                            aria-pressed={period === p}
                            className={cn(
                                'rounded-md px-3 py-1 text-sm transition-colors',
                                period === p
                                    ? 'bg-background font-medium shadow-xs'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {t(':n j', { n: p })}
                        </button>
                    ))}
                </div>
            </div>

            <div
                className={cn(
                    'flex flex-col gap-4 transition-opacity',
                    loading && 'opacity-60',
                )}
            >
                <div
                    className={cn(
                        'grid gap-3 sm:grid-cols-2',
                        kpis.revenue ? 'xl:grid-cols-4' : 'xl:grid-cols-3',
                    )}
                >
                    {kpis.revenue && (
                        <KpiTile
                            icon={Wallet}
                            label={t('Recettes')}
                            value={mad(kpis.revenue.current)}
                            delta={<Delta kpi={kpis.revenue} />}
                            trend={days.map((d) => d.revenue)}
                            caption={caption}
                        />
                    )}
                    <KpiTile
                        icon={Stethoscope}
                        label={t('Consultations')}
                        value={compact(kpis.consultations.current)}
                        delta={<Delta kpi={kpis.consultations} />}
                        trend={days.map((d) => d.consultations)}
                        caption={caption}
                    />
                    <KpiTile
                        icon={UserPlus}
                        label={t('Nouveaux patients')}
                        value={compact(kpis.new_patients.current)}
                        delta={<Delta kpi={kpis.new_patients} />}
                        caption={caption}
                    />
                    <KpiTile
                        icon={UserX}
                        label={t("Taux d'absence")}
                        value={`${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 1 }).format(kpis.no_show_rate.current)} %`}
                        delta={
                            <Delta
                                kpi={kpis.no_show_rate}
                                lowerIsBetter
                                points
                            />
                        }
                        trend={days.map((d) => d.no_show)}
                        caption={caption}
                    />
                </div>

                <div className="grid gap-4 lg:grid-cols-3 [&>*]:min-w-0">
                    {kpis.revenue ? (
                        <Panel
                            title={t('Recettes par jour')}
                            className="lg:col-span-2"
                            actions={
                                <span className="text-sm font-semibold">
                                    {mad(kpis.revenue.current)}
                                </span>
                            }
                        >
                            <AreaChart
                                data={revenuePoints}
                                format={(v) => mad(v * 100)}
                                label={t('Recettes par jour')}
                                valueName={t('Recettes')}
                            />
                            <DataTable
                                summary={t('Voir les données')}
                                columns={[t('Jour'), t('Recettes')]}
                                rows={revenuePoints.map((p) => [
                                    p.label,
                                    mad(p.value * 100),
                                ])}
                            />
                        </Panel>
                    ) : null}
                    <Panel
                        title={t('Consultations par jour')}
                        className={kpis.revenue ? '' : 'lg:col-span-2'}
                    >
                        <ColumnChart
                            data={consultPoints}
                            format={(v) => String(v)}
                            label={t('Consultations par jour')}
                            valueName={t('Consultations')}
                            height={kpis.revenue ? 180 : 220}
                        />
                        <DataTable
                            summary={t('Voir les données')}
                            columns={[t('Jour'), t('Consultations')]}
                            rows={consultPoints.map((p) => [p.label, p.value])}
                        />
                    </Panel>
                    {!kpis.revenue && (
                        <Panel title={t('Types de rendez-vous')}>
                            {types.length ? (
                                <BarList
                                    items={types.map((x) => ({
                                        key: x.name,
                                        name: t(x.name),
                                        value: x.count,
                                    }))}
                                    format={(v) => String(v)}
                                />
                            ) : (
                                <Empty>
                                    {t('Aucune donnée sur la période.')}
                                </Empty>
                            )}
                        </Panel>
                    )}
                </div>

                {kpis.revenue && (
                    <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
                        <Panel title={t('Encaissements par mode de paiement')}>
                            <SegmentedBar
                                parts={parts}
                                format={mad}
                                label={t('Encaissements par mode de paiement')}
                            />
                        </Panel>
                        <Panel
                            title={t('Types de rendez-vous')}
                            actions={
                                <span className="text-xs text-muted-foreground">
                                    {t(':n consultations', { n: totalTypes })}
                                </span>
                            }
                        >
                            {types.length ? (
                                <BarList
                                    items={types.map((x) => ({
                                        key: x.name,
                                        name: t(x.name),
                                        value: x.count,
                                    }))}
                                    format={(v) => String(v)}
                                />
                            ) : (
                                <Empty>
                                    {t('Aucune donnée sur la période.')}
                                </Empty>
                            )}
                        </Panel>
                    </div>
                )}
            </div>
        </section>
    );
}

export default function Dashboard({
    appointments,
    counts,
    cashToday,
    alerts,
    analytics,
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

                <div className="grid gap-4 lg:grid-cols-3 [&>*]:min-w-0">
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

                {analytics && <Activity analytics={analytics} />}
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Tableau de bord', href: '/dashboard' }],
};
