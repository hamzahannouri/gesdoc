import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight,
    CalendarDays,
    CalendarPlus,
    ChevronRight,
    Clock3,
    Info,
    Minus,
    Stethoscope,
    UserPlus,
    UserX,
    Users,
    Wallet,
} from 'lucide-react';
import { Fragment, useState, type ComponentType, type ReactNode } from 'react';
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
import { Empty, Panel, StatusPill } from '@/components/gesdoc/fields';
import { Spine, SpineItem, SpineNow } from '@/components/gesdoc/spine';
import { Button } from '@/components/ui/button';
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
        <div className="flex flex-col gap-2 rounded-lg border bg-card p-4 shadow-xs">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-4" />
                </span>
                {label}
            </div>
            <div className="flex items-end justify-between gap-2">
                <div className="font-display text-2xl font-bold whitespace-nowrap tabular-nums">
                    {value}
                </div>
                {trend && (
                    <div className="hidden min-w-0 shrink overflow-hidden sm:block">
                        <Sparkline values={trend} />
                    </div>
                )}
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
        <section
            className="flex flex-col gap-4 border-t pt-6"
            aria-busy={loading}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold">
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
                    'flex flex-col gap-6 transition-opacity',
                    loading && 'opacity-60',
                )}
            >
                <div
                    className={cn(
                        'grid gap-4 sm:grid-cols-2',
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

const ACTIVE = ['arrived', 'waiting', 'in_consultation'];
const UPCOMING = ['planned', 'confirmed'];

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
    const now = Date.now();

    const tiles: {
        label: string;
        value: number;
        icon: ComponentType<{ className?: string }>;
        href: string;
        tone: string;
        /** Leads to the next tile: the three steps of a visit. */
        step?: boolean;
    }[] = [
        {
            label: t('Rendez-vous du jour'),
            value: counts.total ?? 0,
            icon: CalendarDays,
            href: '/agenda',
            tone: 'confirmed',
            step: true,
        },
        {
            label: t('En attente'),
            value: counts.waiting ?? 0,
            icon: Clock3,
            href: '/salle-attente',
            tone: 'waiting',
            step: true,
        },
        {
            label: t('En consultation'),
            value: counts.in_consultation ?? 0,
            icon: Stethoscope,
            href: '/salle-attente',
            tone: 'consult',
            step: true,
        },
        {
            label: t('À encaisser'),
            value: counts.to_pay ?? 0,
            icon: Wallet,
            href: can('billing.read') ? '/caisse' : '/salle-attente',
            tone: 'pay',
        },
        {
            label: t('Absents'),
            value: counts.no_show ?? 0,
            icon: UserX,
            href: '/agenda',
            tone: 'missed',
        },
    ];

    // Next patient: someone already in the building first, otherwise the next booked slot.
    const next =
        appointments.find((a) => ACTIVE.includes(a.status)) ??
        appointments.find(
            (a) =>
                UPCOMING.includes(a.status) &&
                new Date(a.starts_at).getTime() >= now - 15 * 60_000,
        );

    // The "now" line goes before the first appointment still to come.
    const upcoming = appointments.findIndex(
        (a) => new Date(a.starts_at).getTime() > now,
    );
    const nowAt = upcoming === -1 ? appointments.length : upcoming;
    const nowLine = (
        <SpineNow
            key="now"
            time={formatTime(new Date(now).toISOString(), tz)}
        />
    );

    const cashTotal = cashToday
        ? Object.values(cashToday).reduce((s, v) => s + Number(v), 0)
        : 0;

    const shortcuts = [
        { label: t('Agenda'), icon: CalendarDays, href: '/agenda', show: true },
        {
            label: t("Salle d'attente"),
            icon: Clock3,
            href: '/salle-attente',
            show: true,
        },
        { label: t('Patients'), icon: Users, href: '/patients', show: true },
        {
            label: t('Caisse'),
            icon: Wallet,
            href: '/caisse',
            show: can('billing.read'),
        },
    ].filter((s) => s.show);

    return (
        <>
            <Head title={t('Tableau de bord')} />
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 p-4 md:p-5">
                <header className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="text-sm text-muted-foreground first-letter:uppercase">
                            {formatDate(new Date().toISOString(), tz, {
                                weekday: 'long',
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                            })}
                        </p>
                        <h1 className="text-2xl leading-tight font-bold">
                            {t('Bonjour :name', {
                                name: String(
                                    auth.user?.display_name ??
                                        auth.user?.name ??
                                        '',
                                ),
                            })}
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            {t(auth.role_label ?? '')}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {can('patients.write') && (
                            <Button asChild variant="outline">
                                <Link href="/patients-nouveau">
                                    <UserPlus />
                                    {t('Nouveau patient')}
                                </Link>
                            </Button>
                        )}
                        {can('agenda.write') && (
                            <Button asChild>
                                <Link href="/agenda">
                                    <CalendarPlus />
                                    {t('Nouveau rendez-vous')}
                                </Link>
                            </Button>
                        )}
                    </div>
                </header>

                {alerts.length > 0 && (
                    <div className="grid gap-2">
                        {alerts.map((a, i) => (
                            <div
                                key={i}
                                role={
                                    a.type === 'warning' ? 'alert' : undefined
                                }
                                className={cn(
                                    'flex items-center gap-3 rounded-lg border px-4 py-3 text-sm',
                                    a.type === 'warning'
                                        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                                        : 'border-primary/15 bg-primary/5 text-foreground',
                                )}
                            >
                                {a.type === 'warning' ? (
                                    <AlertTriangle className="size-4 shrink-0" />
                                ) : (
                                    <Info className="size-4 shrink-0 text-primary" />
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

                <section
                    aria-label={t("Aujourd'hui")}
                    className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border shadow-xs sm:grid-cols-3 lg:grid-cols-5"
                >
                    {tiles.map((tile) => (
                        <Link
                            key={tile.label}
                            href={tile.href}
                            data-tone={tile.tone}
                            className={cn(
                                'group relative bg-card px-4 py-3 transition-colors last:col-span-2 hover:bg-accent sm:last:col-span-1',
                                tile.value > 0 &&
                                    'shadow-[inset_0_3px_0_var(--tone)]',
                            )}
                        >
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground group-hover:text-foreground">
                                <tile.icon className="size-3.5 shrink-0 text-(--tone)" />
                                <span className="truncate">{tile.label}</span>
                            </span>
                            <span
                                className={cn(
                                    'mt-0.5 block font-display text-3xl leading-tight font-bold tabular-nums',
                                    tile.value === 0 && 'text-muted-foreground',
                                )}
                            >
                                {tile.value}
                            </span>
                            {tile.step && (
                                <ChevronRight
                                    aria-hidden
                                    className="absolute end-2 top-1/2 hidden size-4 -translate-y-1/2 text-muted-foreground/60 lg:block rtl:rotate-180"
                                />
                            )}
                        </Link>
                    ))}
                </section>

                <div className="grid gap-4 lg:grid-cols-3 [&>*]:min-w-0">
                    <Panel
                        title={t('Rendez-vous du jour')}
                        className="lg:col-span-2"
                        actions={
                            <Link
                                href="/agenda"
                                className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                            >
                                {t("Ouvrir l'agenda")}
                                <ChevronRight className="size-4 rtl:rotate-180" />
                            </Link>
                        }
                    >
                        {appointments.length === 0 ? (
                            <Empty>{t("Aucun rendez-vous aujourd'hui.")}</Empty>
                        ) : (
                            <Spine>
                                {appointments.map((a, index) => {
                                    const isNext = a.id === next?.id;

                                    return (
                                        <Fragment key={a.id}>
                                            {index === nowAt && nowLine}
                                            <SpineItem
                                                time={formatTime(
                                                    a.starts_at,
                                                    tz,
                                                )}
                                                status={a.status}
                                                current={isNext}
                                            >
                                                <div className="min-w-40 flex-1">
                                                    <div className="flex items-center gap-2">
                                                        {a.patient ? (
                                                            <Link
                                                                href={`/patients/${a.patient.id}`}
                                                                className="truncate font-semibold hover:underline"
                                                            >
                                                                {
                                                                    a.patient
                                                                        .full_name
                                                                }
                                                            </Link>
                                                        ) : (
                                                            '—'
                                                        )}
                                                        {isNext && (
                                                            <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
                                                                {t('Prochain')}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                        {a.type && (
                                                            <span
                                                                className="size-2 shrink-0 rounded-[2px]"
                                                                style={{
                                                                    background:
                                                                        a.type
                                                                            .color,
                                                                }}
                                                                aria-hidden
                                                            />
                                                        )}
                                                        <span className="truncate">
                                                            {[
                                                                a.type?.name
                                                                    ? t(
                                                                          a.type
                                                                              .name,
                                                                      )
                                                                    : null,
                                                                a.doctor,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(' · ')}
                                                        </span>
                                                    </div>
                                                </div>
                                                <StatusPill
                                                    status={a.status}
                                                    label={t(
                                                        STATUS_LABELS[
                                                            a.status
                                                        ] ?? a.status,
                                                    )}
                                                />
                                            </SpineItem>
                                        </Fragment>
                                    );
                                })}
                                {nowAt === appointments.length && nowLine}
                            </Spine>
                        )}
                    </Panel>

                    <div className="flex flex-col gap-4">
                        {cashToday && (
                            <Panel
                                title={t('Encaissements du jour')}
                                actions={
                                    <Link
                                        href="/caisse"
                                        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                                    >
                                        {t('Caisse')}
                                        <ChevronRight className="size-4 rtl:rotate-180" />
                                    </Link>
                                }
                            >
                                <div className="font-display text-3xl font-bold tabular-nums">
                                    {money(cashTotal)}
                                </div>
                                <p className="mb-4 text-xs text-muted-foreground">
                                    {cashTotal > 0
                                        ? t("Total encaissé aujourd'hui")
                                        : t("Aucun encaissement aujourd'hui.")}
                                </p>
                                <ul className="flex flex-col gap-3 text-sm">
                                    {Object.entries(METHOD_LABELS).map(
                                        ([k, label]) => {
                                            const v = Number(cashToday[k] ?? 0);
                                            return (
                                                <li key={k}>
                                                    <div className="mb-1 flex justify-between gap-2">
                                                        <span className="flex items-center gap-2">
                                                            <span
                                                                className="size-2.5 rounded-full"
                                                                style={{
                                                                    background:
                                                                        PART_COLORS[
                                                                            k
                                                                        ]
                                                                            ?.color,
                                                                }}
                                                                aria-hidden
                                                            />
                                                            {t(label)}
                                                        </span>
                                                        <span className="font-medium tabular-nums">
                                                            {money(v)}
                                                        </span>
                                                    </div>
                                                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                                        <div
                                                            className="h-full rounded-full"
                                                            style={{
                                                                width: `${cashTotal ? (100 * v) / cashTotal : 0}%`,
                                                                background:
                                                                    PART_COLORS[
                                                                        k
                                                                    ]?.color,
                                                            }}
                                                        />
                                                    </div>
                                                </li>
                                            );
                                        },
                                    )}
                                </ul>
                            </Panel>
                        )}

                        <Panel title={t('Accès rapides')}>
                            <div className="grid grid-cols-2 gap-2">
                                {shortcuts.map((s) => (
                                    <Link
                                        key={s.href}
                                        href={s.href}
                                        className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold transition-colors hover:border-primary/40 hover:bg-accent"
                                    >
                                        <s.icon className="size-4 shrink-0 text-primary" />
                                        {s.label}
                                    </Link>
                                ))}
                            </div>
                        </Panel>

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
                                            <span
                                                className="font-medium"
                                                dir="ltr"
                                            >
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

                {analytics && <Activity analytics={analytics} />}
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Tableau de bord', href: '/dashboard' }],
};
