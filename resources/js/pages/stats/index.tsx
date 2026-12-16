import { Head, router } from '@inertiajs/react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { useState } from 'react';
import {
    Empty,
    Field,
    NativeSelect,
    PageHeader,
    Panel,
} from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { money } from '@/lib/format';
import { useT } from '@/lib/i18n';

type Report = {
    period: { from: string; to: string; by: 'day' | 'month' };
    totals: {
        consultations: number;
        patients_seen: number;
        new_patients: number;
        appointments: number;
        no_shows: number;
        no_show_rate: number | null;
        revenue_cents: number;
        invoiced_cents: number;
        organism_share_cents: number;
    };
    byDoctor: {
        id: number;
        name: string;
        consultations: number;
        new_patients: number;
        no_shows: number;
        revenue_cents: number;
    }[];
    byMethod: Record<string, number>;
    byAct: {
        code: string;
        label: string;
        count: number;
        total_cents: number;
    }[];
    series: { bucket: string; consultations: number; revenue_cents: number }[];
    diagnoses?: {
        top: { code: string; count: number }[];
        without_code: number;
    };
    demographics?: {
        bands: { band: string; F: number; M: number }[];
        unknown_age: number;
    };
};
type Props = {
    filters: { from: string; to: string; doctor_id: number | null };
    doctors: { id: number; name: string }[];
    report: Report;
    ownOnly: boolean;
};

const METHODS: Record<string, string> = {
    cash: 'Espèces',
    card: 'Carte bancaire',
    cheque: 'Chèque',
    transfer: 'Virement',
};

function iso(d: Date) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function presets(): [string, string, string][] {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const q = Math.floor(m / 3) * 3;

    return [
        ['Ce mois', iso(new Date(y, m, 1)), iso(now)],
        ['Mois dernier', iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))],
        ['Ce trimestre', iso(new Date(y, q, 1)), iso(now)],
        ['Cette année', iso(new Date(y, 0, 1)), iso(now)],
        [
            'Année dernière',
            iso(new Date(y - 1, 0, 1)),
            iso(new Date(y - 1, 11, 31)),
        ],
    ];
}

export default function Stats({ filters, doctors, report, ownOnly }: Props) {
    const t = useT();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [doctor, setDoctor] = useState(
        filters.doctor_id ? String(filters.doctor_id) : '',
    );
    const query = (f = from, tt = to, d = doctor) => ({
        du: f,
        au: tt,
        ...(d && !ownOnly ? { medecin: d } : {}),
    });
    const qs = new URLSearchParams(
        query() as Record<string, string>,
    ).toString();
    const apply = (f = from, tt = to, d = doctor) =>
        router.get('/statistiques', query(f, tt, d), {
            preserveScroll: true,
            preserveState: true,
        });
    const r = report;
    const methodTotal = Object.values(r.byMethod).reduce((a, b) => a + b, 0);

    return (
        <>
            <Head title={t('Statistiques')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={ownOnly ? t('Mes statistiques') : t('Statistiques')}
                    actions={
                        <>
                            <Button variant="outline" asChild>
                                <a href={`/statistiques/excel?${qs}`}>
                                    <FileSpreadsheet className="size-4" />{' '}
                                    {t('Excel')}
                                </a>
                            </Button>
                            <Button variant="outline" asChild>
                                <a
                                    href={`/statistiques/imprimer?${qs}`}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <Printer className="size-4" />{' '}
                                    {t('PDF / imprimer')}
                                </a>
                            </Button>
                        </>
                    }
                />
                <Panel>
                    <div className="flex flex-wrap items-end gap-3">
                        <Field label={t('Du')}>
                            <Input
                                type="date"
                                value={from}
                                onChange={(e) => setFrom(e.target.value)}
                            />
                        </Field>
                        <Field label={t('Au')}>
                            <Input
                                type="date"
                                value={to}
                                onChange={(e) => setTo(e.target.value)}
                            />
                        </Field>
                        {!ownOnly && doctors.length > 1 && (
                            <Field label={t('Médecin')}>
                                <NativeSelect
                                    value={doctor}
                                    onChange={(e) => setDoctor(e.target.value)}
                                >
                                    <option value="">{t('Tous')}</option>
                                    {doctors.map((d) => (
                                        <option key={d.id} value={d.id}>
                                            {d.name}
                                        </option>
                                    ))}
                                </NativeSelect>
                            </Field>
                        )}
                        <Button onClick={() => apply()}>{t('Afficher')}</Button>
                        <div className="flex flex-wrap gap-1">
                            {presets().map(([label, f, tt]) => (
                                <Button
                                    key={label}
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                        setFrom(f);
                                        setTo(tt);
                                        apply(f, tt);
                                    }}
                                >
                                    {t(label)}
                                </Button>
                            ))}
                        </div>
                    </div>
                </Panel>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Kpi
                        label={t('Consultations')}
                        value={String(r.totals.consultations)}
                        sub={t(':n patients vus', {
                            n: r.totals.patients_seen,
                        })}
                    />
                    <Kpi
                        label={t('Nouveaux patients')}
                        value={String(r.totals.new_patients)}
                    />
                    <Kpi
                        label={t('Taux d’absence')}
                        value={
                            r.totals.no_show_rate !== null
                                ? `${r.totals.no_show_rate} %`
                                : '—'
                        }
                        sub={t(':n absence(s) sur :m rendez-vous', {
                            n: r.totals.no_shows,
                            m: r.totals.appointments,
                        })}
                    />
                    <Kpi
                        label={t('Encaissé')}
                        value={money(r.totals.revenue_cents)}
                        sub={`${t('Facturé')} ${money(r.totals.invoiced_cents)}`}
                    />
                </div>

                <Panel
                    title={
                        r.period.by === 'day'
                            ? t('Évolution par jour')
                            : t('Évolution par mois')
                    }
                >
                    {r.series.length === 0 ? (
                        <Empty>{t('Aucune activité sur cette période.')}</Empty>
                    ) : (
                        <Bars series={r.series} />
                    )}
                </Panel>

                <div className="grid gap-4 lg:grid-cols-2">
                    <Panel title={t('Par médecin')}>
                        <table className="w-full text-sm">
                            <thead className="text-xs text-muted-foreground">
                                <tr className="border-b">
                                    <th className="py-2 text-start font-medium">
                                        {t('Médecin')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Consultations')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Nouveaux')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Absences')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Encaissé')}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {r.byDoctor.map((d) => (
                                    <tr
                                        key={d.id}
                                        className="border-b last:border-0"
                                    >
                                        <td className="py-1.5">{d.name}</td>
                                        <td className="py-1.5 text-end tabular-nums">
                                            {d.consultations}
                                        </td>
                                        <td className="py-1.5 text-end tabular-nums">
                                            {d.new_patients}
                                        </td>
                                        <td className="py-1.5 text-end tabular-nums">
                                            {d.no_shows}
                                        </td>
                                        <td className="py-1.5 text-end tabular-nums">
                                            {money(d.revenue_cents)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </Panel>
                    <Panel title={t('Encaissements par mode de paiement')}>
                        {methodTotal === 0 ? (
                            <Empty>{t('Aucun encaissement.')}</Empty>
                        ) : (
                            <ul className="grid gap-2 text-sm">
                                {Object.entries(r.byMethod).map(([m, v]) => (
                                    <li key={m}>
                                        <div className="flex justify-between">
                                            <span>{t(METHODS[m] ?? m)}</span>
                                            <span className="tabular-nums">
                                                {money(v)}
                                            </span>
                                        </div>
                                        <div className="mt-1 h-2 rounded bg-muted">
                                            <div
                                                className="h-2 rounded bg-primary"
                                                style={{
                                                    width: `${Math.max(0, (v * 100) / methodTotal)}%`,
                                                }}
                                            />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {r.totals.organism_share_cents > 0 && (
                            <p className="mt-3 text-sm text-muted-foreground">
                                {t(
                                    'Part attendue des organismes (tiers payant)',
                                )}{' '}
                                : {money(r.totals.organism_share_cents)}
                            </p>
                        )}
                    </Panel>
                </div>

                <Panel title={t('Par acte')}>
                    {r.byAct.length === 0 ? (
                        <Empty>{t('Aucun acte facturé.')}</Empty>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="text-xs text-muted-foreground">
                                <tr className="border-b">
                                    <th className="py-2 text-start font-medium">
                                        {t('Code')}
                                    </th>
                                    <th className="py-2 text-start font-medium">
                                        {t('Acte')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Nombre')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Total')}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {r.byAct.map((a) => (
                                    <tr
                                        key={`${a.code}-${a.label}`}
                                        className="border-b last:border-0"
                                    >
                                        <td className="py-1.5 font-mono text-xs">
                                            {a.code}
                                        </td>
                                        <td className="py-1.5">{a.label}</td>
                                        <td className="py-1.5 text-end tabular-nums">
                                            {a.count}
                                        </td>
                                        <td className="py-1.5 text-end tabular-nums">
                                            {money(a.total_cents)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </Panel>

                {r.demographics && r.diagnoses && (
                    <div className="grid gap-4 lg:grid-cols-2">
                        <Panel title={t('Patients vus par âge et par sexe')}>
                            <Pyramid bands={r.demographics.bands} />
                            {r.demographics.unknown_age > 0 && (
                                <p className="mt-2 text-xs text-muted-foreground">
                                    {t(':n patient(s) sans date de naissance', {
                                        n: r.demographics.unknown_age,
                                    })}
                                </p>
                            )}
                        </Panel>
                        <Panel
                            title={t('Diagnostics les plus fréquents (CIM-10)')}
                        >
                            {r.diagnoses.top.length === 0 ? (
                                <Empty>
                                    {t(
                                        'Aucun code CIM-10 saisi sur cette période.',
                                    )}
                                </Empty>
                            ) : (
                                <ol className="grid gap-1 text-sm">
                                    {r.diagnoses.top.map((d) => (
                                        <li
                                            key={d.code}
                                            className="flex justify-between"
                                        >
                                            <span className="font-mono">
                                                {d.code}
                                            </span>
                                            <span className="tabular-nums">
                                                {d.count}
                                            </span>
                                        </li>
                                    ))}
                                </ol>
                            )}
                            {r.diagnoses.without_code > 0 && (
                                <p className="mt-2 text-xs text-muted-foreground">
                                    {t(
                                        ':n consultation(s) sans code CIM-10 ne sont pas comptées.',
                                        { n: r.diagnoses.without_code },
                                    )}
                                </p>
                            )}
                        </Panel>
                    </div>
                )}
            </div>
        </>
    );
}

function Kpi({
    label,
    value,
    sub,
}: {
    label: string;
    value: string;
    sub?: string;
}) {
    return (
        <div className="rounded-xl border bg-card p-4 shadow-xs">
            <div className="text-sm text-muted-foreground">{label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">
                {value}
            </div>
            {sub && (
                <div className="mt-1 text-xs text-muted-foreground">{sub}</div>
            )}
        </div>
    );
}

/** Consultations as bars, receipts as a line, on two scales. */
function Bars({ series }: { series: Report['series'] }) {
    const t = useT();
    const W = 760;
    const H = 200;
    const P = { l: 8, r: 8, t: 10, b: 22 };
    const maxC = Math.max(1, ...series.map((s) => s.consultations));
    const maxR = Math.max(1, ...series.map((s) => s.revenue_cents));
    const step = (W - P.l - P.r) / series.length;
    const y = (v: number, max: number) => P.t + (1 - v / max) * (H - P.t - P.b);
    const label = (b: string) =>
        b.length === 7
            ? `${b.slice(5)}/${b.slice(2, 4)}`
            : `${b.slice(8)}/${b.slice(5, 7)}`;
    const every = Math.ceil(series.length / 12);

    return (
        <div>
            <svg
                viewBox={`0 0 ${W} ${H}`}
                className="w-full"
                role="img"
                aria-label={t('Évolution')}
            >
                {series.map((s, i) => (
                    <g key={s.bucket}>
                        <rect
                            x={P.l + i * step + step * 0.15}
                            width={step * 0.7}
                            y={y(s.consultations, maxC)}
                            height={H - P.b - y(s.consultations, maxC)}
                            className="fill-primary/30"
                        >
                            <title>{`${label(s.bucket)} : ${s.consultations} ${t('consultations')} · ${money(s.revenue_cents)}`}</title>
                        </rect>
                        {i % every === 0 && (
                            <text
                                x={P.l + i * step + step / 2}
                                y={H - 6}
                                textAnchor="middle"
                                className="fill-muted-foreground text-[10px]"
                            >
                                {label(s.bucket)}
                            </text>
                        )}
                    </g>
                ))}
                <polyline
                    fill="none"
                    className="stroke-emerald-600"
                    strokeWidth={2}
                    points={series
                        .map(
                            (s, i) =>
                                `${P.l + i * step + step / 2},${y(s.revenue_cents, maxR)}`,
                        )
                        .join(' ')}
                />
            </svg>
            <div className="mt-1 flex gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                    <span className="inline-block size-3 rounded-sm bg-primary/30" />{' '}
                    {t('Consultations')}
                </span>
                <span className="flex items-center gap-1">
                    <span className="inline-block h-0.5 w-4 bg-emerald-600" />{' '}
                    {t('Encaissé')}
                </span>
            </div>
        </div>
    );
}

function Pyramid({
    bands,
}: {
    bands: { band: string; F: number; M: number }[];
}) {
    const t = useT();
    const max = Math.max(1, ...bands.flatMap((b) => [b.F, b.M]));

    return (
        <div className="grid gap-1 text-sm">
            <div className="grid grid-cols-[1fr_64px_1fr] text-xs text-muted-foreground">
                <span className="text-end">{t('Femmes')}</span>
                <span />
                <span>{t('Hommes')}</span>
            </div>
            {[...bands].reverse().map((b) => (
                <div
                    key={b.band}
                    className="grid grid-cols-[1fr_64px_1fr] items-center gap-1"
                >
                    <div className="flex justify-end">
                        <div
                            className="h-4 rounded-s bg-rose-400/70"
                            style={{ width: `${(b.F * 100) / max}%` }}
                            title={String(b.F)}
                        />
                    </div>
                    <span className="text-center text-xs">{b.band}</span>
                    <div>
                        <div
                            className="h-4 rounded-e bg-sky-500/70"
                            style={{ width: `${(b.M * 100) / max}%` }}
                            title={String(b.M)}
                        />
                    </div>
                </div>
            ))}
        </div>
    );
}

Stats.layout = {
    breadcrumbs: [{ title: 'Statistiques', href: '/statistiques' }],
};
