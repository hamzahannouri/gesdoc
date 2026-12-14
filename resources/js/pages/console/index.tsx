import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import {
    Empty,
    Field,
    NativeSelect,
    PageHeader,
    Panel,
    Textarea,
} from '@/components/gesdoc/fields';
import { Pill } from '@/components/gesdoc/pill';
import type { PillTone } from '@/components/gesdoc/pill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDate, formatDateTime, money, useTimezone } from '@/lib/format';
import { useT } from '@/lib/i18n';

type Row = {
    id: number;
    name: string;
    city: string | null;
    email: string | null;
    phone: string | null;
    status: string;
    plan: string | null;
    plan_id: number | null;
    cycle: string | null;
    trial_ends_at: string | null;
    period_ends_at: string | null;
    cancelled_at: string | null;
    created_at: string;
    users: number;
    doctors: number;
    storage_bytes: number;
    storage_limit_mb: number | null;
    max_users: number | null;
    sms_month: number;
    sms_credits: number;
};
type Pending = {
    id: number;
    number: string;
    label: string;
    total_cents: number;
    status: 'due' | 'pending';
    payment_reference: string | null;
    cabinet: string | null;
    created_at: string;
};
type Announcement = {
    id: number;
    level: 'info' | 'maintenance';
    message_fr: string;
    message_ar: string | null;
    starts_at: string;
    ends_at: string | null;
};
type Props = {
    indicators: {
        mrr_cents: number;
        paying: number;
        by_status: Record<string, number>;
        by_plan: Record<string, number>;
        cancellations_month: number;
        signups_month: number;
        collected_month_cents: number;
        awaiting_transfer: number;
    };
    cabinets: {
        data: Row[];
        links: { url: string | null; label: string; active: boolean }[];
        total: number;
    };
    filters: { statut: string | null; q: string };
    plans: { id: number; name: string; monthly_price_cents: number | null }[];
    pending: Pending[];
    announcements: Announcement[];
};

const STATUS: Record<string, [string, PillTone]> = {
    active: ['Actif', 'green'],
    trial: ['Essai', 'blue'],
    read_only: ['Lecture seule', 'red'],
    suspended: ['Suspendu', 'red'],
    cancelled: ['Résilié', 'amber'],
    closed: ['Fermé', 'gray'],
};

/** SP-03, SP-07 and SP-08: the GesDoc staff console. */
export default function Console({
    indicators,
    cabinets,
    filters,
    plans,
    pending,
    announcements,
}: Props) {
    const t = useT();
    const tz = useTimezone();
    const [q, setQ] = useState(filters.q);
    const search = (statut: string | null, text: string) =>
        router.get(
            '/console',
            { ...(statut ? { statut } : {}), ...(text ? { q: text } : {}) },
            { preserveState: true, preserveScroll: true },
        );

    return (
        <>
            <Head title={t('Console GesDoc')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Console GesDoc')}
                    subtitle={t(
                        'Comptes des cabinets, abonnements et annonces.',
                    )}
                />
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                    <Stat
                        label={t('Revenu mensuel récurrent (HT)')}
                        value={money(indicators.mrr_cents)}
                    />
                    <Stat
                        label={t('Cabinets payants')}
                        value={String(indicators.paying)}
                    />
                    <Stat
                        label={t('Encaissé ce mois (TTC)')}
                        value={money(indicators.collected_month_cents)}
                    />
                    <Stat
                        label={t('Inscriptions ce mois')}
                        value={String(indicators.signups_month)}
                    />
                    <Stat
                        label={t('Résiliations ce mois')}
                        value={String(indicators.cancellations_month)}
                    />
                    <Stat
                        label={t('Virements à vérifier')}
                        value={String(indicators.awaiting_transfer)}
                    />
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                    {Object.entries(indicators.by_status).map(([s, n]) => (
                        <Pill key={s} tone={STATUS[s]?.[1] ?? 'gray'}>
                            {t(STATUS[s]?.[0] ?? s)} : {n}
                        </Pill>
                    ))}
                    {Object.entries(indicators.by_plan).map(([p, n]) => (
                        <Pill key={p}>
                            {p} : {n}
                        </Pill>
                    ))}
                </div>

                <Panel title={t('Factures en attente')}>
                    {pending.length === 0 ? (
                        <Empty>{t('Aucune facture en attente.')}</Empty>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <tbody>
                                    {pending.map((i) => (
                                        <tr
                                            key={i.id}
                                            className="border-t first:border-0"
                                        >
                                            <td className="py-1.5 font-mono text-xs">
                                                {i.number}
                                            </td>
                                            <td>{i.cabinet}</td>
                                            <td className="text-xs text-muted-foreground">
                                                {i.label}
                                            </td>
                                            <td className="text-end">
                                                {money(i.total_cents)}
                                            </td>
                                            <td>
                                                {i.status === 'pending' ? (
                                                    <Pill tone="amber">
                                                        {t(
                                                            'Virement signalé : :r',
                                                            {
                                                                r:
                                                                    i.payment_reference ??
                                                                    '—',
                                                            },
                                                        )}
                                                    </Pill>
                                                ) : (
                                                    <Pill>{t('À payer')}</Pill>
                                                )}
                                            </td>
                                            <td className="space-x-1 text-end whitespace-nowrap">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                        window.confirm(
                                                            t(
                                                                'Confirmer le paiement de :n ?',
                                                                { n: i.number },
                                                            ),
                                                        ) &&
                                                        router.post(
                                                            `/console/factures/${i.id}/payee`,
                                                            {},
                                                            {
                                                                preserveScroll: true,
                                                            },
                                                        )
                                                    }
                                                >
                                                    {t('Marquer payée')}
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() =>
                                                        window.confirm(
                                                            t(
                                                                'Annuler la facture :n ?',
                                                                { n: i.number },
                                                            ),
                                                        ) &&
                                                        router.post(
                                                            `/console/factures/${i.id}/annuler`,
                                                            {},
                                                            {
                                                                preserveScroll: true,
                                                            },
                                                        )
                                                    }
                                                >
                                                    {t('Annuler')}
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Panel>

                <Panel
                    title={t('Cabinets (:n)', { n: cabinets.total })}
                    actions={
                        <div className="flex gap-2">
                            <NativeSelect
                                value={filters.statut ?? ''}
                                onChange={(e) =>
                                    search(e.target.value || null, q)
                                }
                            >
                                <option value="">
                                    {t('Tous les statuts')}
                                </option>
                                {Object.entries(STATUS).map(([s, [label]]) => (
                                    <option key={s} value={s}>
                                        {t(label)}
                                    </option>
                                ))}
                            </NativeSelect>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    search(filters.statut, q);
                                }}
                            >
                                <Input
                                    className="h-9 w-48"
                                    placeholder={t('Nom, ville ou e-mail')}
                                    value={q}
                                    onChange={(e) => setQ(e.target.value)}
                                />
                            </form>
                        </div>
                    }
                >
                    {cabinets.data.length === 0 ? (
                        <Empty>{t('Aucun cabinet.')}</Empty>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="text-xs text-muted-foreground">
                                    <tr>
                                        <th className="py-1 text-start">
                                            {t('Cabinet')}
                                        </th>
                                        <th className="text-start">
                                            {t('Formule')}
                                        </th>
                                        <th className="text-start">
                                            {t('Statut')}
                                        </th>
                                        <th className="text-start">
                                            {t('Échéance')}
                                        </th>
                                        <th className="text-end">
                                            {t('Utilisateurs')}
                                        </th>
                                        <th className="text-end">
                                            {t('Stockage')}
                                        </th>
                                        <th className="text-end">
                                            {t('SMS ce mois')}
                                        </th>
                                        <th />
                                    </tr>
                                </thead>
                                <tbody>
                                    {cabinets.data.map((c) => (
                                        <CabinetRow
                                            key={c.id}
                                            row={c}
                                            plans={plans}
                                            tz={tz}
                                        />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <div className="mt-3 flex flex-wrap gap-1">
                        {cabinets.links.length > 3 &&
                            cabinets.links.map((l, i) =>
                                l.url ? (
                                    <Link
                                        key={i}
                                        href={l.url}
                                        preserveScroll
                                        className={`rounded border px-2 py-0.5 text-xs ${l.active ? 'bg-primary text-primary-foreground' : ''}`}
                                    >
                                        <span
                                            dangerouslySetInnerHTML={{
                                                __html: l.label,
                                            }}
                                        />
                                    </Link>
                                ) : null,
                            )}
                    </div>
                </Panel>

                <Announcements items={announcements} tz={tz} />
            </div>
        </>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-xl border bg-card p-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-xl font-semibold">{value}</div>
        </div>
    );
}

function CabinetRow({
    row,
    plans,
    tz,
}: {
    row: Row;
    plans: Props['plans'];
    tz: string;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [planId, setPlanId] = useState(
        row.plan_id ? String(row.plan_id) : '',
    );
    const [until, setUntil] = useState('');
    const [label, tone] = STATUS[row.status] ?? [row.status, 'gray'];
    const due = row.status === 'trial' ? row.trial_ends_at : row.period_ends_at;
    const gb = (row.storage_bytes / 1024 / 1024 / 1024).toFixed(2);

    return (
        <>
            <tr className="border-t">
                <td className="py-1.5">
                    <div className="font-medium">{row.name}</div>
                    <div className="text-xs text-muted-foreground">
                        {[row.city, row.email, row.phone]
                            .filter(Boolean)
                            .join(' · ')}
                    </div>
                </td>
                <td>
                    {row.plan ?? t('Pilote')}
                    {row.cycle === 'yearly' && (
                        <span className="text-xs text-muted-foreground">
                            {' '}
                            ({t('annuel')})
                        </span>
                    )}
                </td>
                <td>
                    <Pill tone={tone}>{t(label)}</Pill>
                    {row.cancelled_at && row.status === 'active' && (
                        <div className="text-xs text-muted-foreground">
                            {t('résilié le :d', {
                                d: formatDate(row.cancelled_at, tz),
                            })}
                        </div>
                    )}
                </td>
                <td className="text-xs">{due ? formatDate(due, tz) : '—'}</td>
                <td className="text-end">
                    {row.users}
                    {row.max_users !== null && ` / ${row.max_users}`}
                </td>
                <td className="text-end">
                    {gb} {t('Go')}
                </td>
                <td className="text-end">
                    {row.sms_month}{' '}
                    <span className="text-xs text-muted-foreground">
                        ({row.sms_credits})
                    </span>
                </td>
                <td className="text-end">
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setOpen(!open)}
                    >
                        {open ? t('Fermer') : t('Gérer')}
                    </Button>
                </td>
            </tr>
            {open && (
                <tr>
                    <td colSpan={8} className="bg-muted/30 p-3">
                        <div className="flex flex-wrap items-end gap-3">
                            <Field label={t('Formule attribuée')}>
                                <NativeSelect
                                    value={planId}
                                    onChange={(e) => setPlanId(e.target.value)}
                                >
                                    <option value="">
                                        {t('Conditions pilote (sans formule)')}
                                    </option>
                                    {plans.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                                </NativeSelect>
                            </Field>
                            <Field label={t("Payée jusqu'au (facultatif)")}>
                                <Input
                                    type="date"
                                    value={until}
                                    onChange={(e) => setUntil(e.target.value)}
                                />
                            </Field>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                    router.post(
                                        `/console/cabinets/${row.id}/formule`,
                                        {
                                            plan_id: planId || null,
                                            period_ends_at: until || null,
                                        },
                                        { preserveScroll: true },
                                    )
                                }
                            >
                                {t('Attribuer')}
                            </Button>
                            <span className="grow" />
                            {['suspended', 'read_only', 'closed'].includes(
                                row.status,
                            ) ? (
                                <Button
                                    size="sm"
                                    onClick={() =>
                                        router.post(
                                            `/console/cabinets/${row.id}/reactiver`,
                                            {},
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    {t('Réactiver')}
                                </Button>
                            ) : (
                                <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => {
                                        const reason = window.prompt(
                                            t(
                                                'Motif de la suspension (visible dans le journal) :',
                                            ),
                                        );
                                        if (reason) {
                                            router.post(
                                                `/console/cabinets/${row.id}/suspendre`,
                                                { reason },
                                                { preserveScroll: true },
                                            );
                                        }
                                    }}
                                >
                                    {t('Suspendre')}
                                </Button>
                            )}
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                            {t(
                                'Créé le :d. La console ne donne pas accès aux dossiers des patients.',
                                { d: formatDateTime(row.created_at, tz) },
                            )}
                        </p>
                    </td>
                </tr>
            )}
        </>
    );
}

function Announcements({ items, tz }: { items: Announcement[]; tz: string }) {
    const t = useT();
    const empty = {
        id: null as number | null,
        level: 'info' as Announcement['level'],
        message_fr: '',
        message_ar: '',
        starts_at: new Date().toISOString().slice(0, 16),
        ends_at: '',
    };
    const [form, setForm] = useState(empty);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const save = () =>
        router.post(
            '/console/annonces',
            {
                ...form,
                ends_at: form.ends_at || null,
                message_ar: form.message_ar || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setForm(empty);
                    setErrors({});
                },
                onError: setErrors,
            },
        );

    return (
        <Panel title={t('Annonces aux cabinets')}>
            <div className="grid gap-3 md:grid-cols-2">
                <div className="grid gap-2">
                    <Field label={t('Type')}>
                        <NativeSelect
                            value={form.level}
                            onChange={(e) =>
                                setForm({
                                    ...form,
                                    level: e.target
                                        .value as Announcement['level'],
                                })
                            }
                        >
                            <option value="info">{t('Information')}</option>
                            <option value="maintenance">
                                {t('Maintenance programmée')}
                            </option>
                        </NativeSelect>
                    </Field>
                    <Field
                        label={t('Message en français')}
                        error={errors.message_fr}
                    >
                        <Textarea
                            rows={2}
                            value={form.message_fr}
                            onChange={(e) =>
                                setForm({ ...form, message_fr: e.target.value })
                            }
                        />
                    </Field>
                    <Field
                        label={t('Message en arabe (facultatif)')}
                        error={errors.message_ar}
                    >
                        <Textarea
                            dir="rtl"
                            rows={2}
                            value={form.message_ar}
                            onChange={(e) =>
                                setForm({ ...form, message_ar: e.target.value })
                            }
                        />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={t('Début')} error={errors.starts_at}>
                            <Input
                                type="datetime-local"
                                value={form.starts_at}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        starts_at: e.target.value,
                                    })
                                }
                            />
                        </Field>
                        <Field
                            label={t('Fin (facultatif)')}
                            error={errors.ends_at}
                        >
                            <Input
                                type="datetime-local"
                                value={form.ends_at}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        ends_at: e.target.value,
                                    })
                                }
                            />
                        </Field>
                    </div>
                    <div className="flex gap-2">
                        <Button size="sm" onClick={save}>
                            {form.id ? t('Enregistrer') : t('Publier')}
                        </Button>
                        {form.id && (
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setForm(empty)}
                            >
                                {t('Annuler')}
                            </Button>
                        )}
                    </div>
                </div>
                <div className="grid content-start gap-2">
                    {items.length === 0 && (
                        <Empty>{t('Aucune annonce.')}</Empty>
                    )}
                    {items.map((a) => (
                        <div
                            key={a.id}
                            className="rounded-lg border p-2 text-sm"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <Pill
                                    tone={
                                        a.level === 'maintenance'
                                            ? 'amber'
                                            : 'blue'
                                    }
                                >
                                    {a.level === 'maintenance'
                                        ? t('Maintenance')
                                        : t('Information')}
                                </Pill>
                                <span className="text-xs text-muted-foreground">
                                    {formatDateTime(a.starts_at, tz)}
                                    {a.ends_at &&
                                        ` → ${formatDateTime(a.ends_at, tz)}`}
                                </span>
                            </div>
                            <p className="mt-1">{a.message_fr}</p>
                            {a.message_ar && (
                                <p dir="rtl" className="text-muted-foreground">
                                    {a.message_ar}
                                </p>
                            )}
                            <div className="mt-1 flex gap-2 text-xs">
                                <button
                                    type="button"
                                    className="underline"
                                    onClick={() =>
                                        setForm({
                                            id: a.id,
                                            level: a.level,
                                            message_fr: a.message_fr,
                                            message_ar: a.message_ar ?? '',
                                            starts_at: a.starts_at.slice(0, 16),
                                            ends_at:
                                                a.ends_at?.slice(0, 16) ?? '',
                                        })
                                    }
                                >
                                    {t('Modifier')}
                                </button>
                                <button
                                    type="button"
                                    className="text-destructive underline"
                                    onClick={() =>
                                        router.delete(
                                            `/console/annonces/${a.id}`,
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    {t('Supprimer')}
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </Panel>
    );
}

Console.layout = {
    breadcrumbs: [{ title: 'Console GesDoc', href: '/console' }],
};
