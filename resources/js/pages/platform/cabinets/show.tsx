import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';
import {
    Empty,
    Field,
    NativeSelect,
    PageHeader,
    Panel,
    Textarea,
} from '@/components/gesdoc/fields';
import { StatePill } from '@/components/gesdoc/state-pill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDateTime, money, toCents } from '@/lib/format';
import { useT } from '@/lib/i18n';
import {
    bytes,
    CYCLE_LABELS,
    day,
    PAYMENT_METHOD_LABELS,
    STATUS_LABELS,
} from '@/lib/platform';
import type { MetierOption, ModuleOption, PlanOption } from './create';
import { ModulePicker } from './create';

type Payment = {
    id: number;
    amount_cents: number;
    paid_on: string;
    method: string;
    reference: string | null;
    period_start: string;
    period_end: string;
    recorded_by: string | null;
};

type Props = {
    cabinet: {
        id: number;
        name: string;
        city: string | null;
        phone: string | null;
        email: string | null;
        metier: string;
        metier_label: string;
        extra_modules: string[];
        modules: string[];
        created_at: string | null;
        active_users: number;
        max_users: number | null;
        login_url: string | null;
    };
    subscription: {
        plan_id: number;
        plan: string;
        billing_cycle: string;
        status: string;
        state: string;
        access: string;
        started_on: string;
        current_period_end: string;
        grace_ends_on: string;
        grace_days: number | null;
        notes: string | null;
        price_cents: number;
        storage_limit_mb: number | null;
        payments: Payment[];
    } | null;
    members: {
        user_id: number;
        name: string;
        email: string;
        role: string;
        role_label: string;
        is_active: boolean;
        two_factor: boolean;
        last_login_at: string | null;
    }[];
    usages: {
        measured_at: string;
        db_bytes: number;
        file_bytes: number;
        patients_count: number;
        consultations_count: number;
        documents_count: number;
    }[];
    plans: PlanOption[];
    metiers: MetierOption[];
    modules: ModuleOption[];
    statuses: string[];
    methods: string[];
};

const TZ = 'Africa/Casablanca';
const ACCESS_LABELS: Record<string, string> = {
    full: 'Accès complet',
    grace: 'Délai de grâce (accès complet)',
    read_only: 'Consultation seule',
    suspended: 'Bloqué (export seulement)',
};

export default function PlatformCabinetShow(props: Props) {
    const t = useT();
    const { cabinet, subscription: s, members, usages } = props;
    const latest = usages[0];
    const today = new Date().toISOString().slice(0, 10);

    const sub = useForm({
        plan_id: s?.plan_id ?? props.plans[0]?.id ?? 0,
        billing_cycle: s?.billing_cycle ?? 'monthly',
        status: s?.status ?? 'active',
        current_period_end: s?.current_period_end ?? today,
        grace_days: s?.grace_days ?? '',
        notes: s?.notes ?? '',
    });
    const pay = useForm({
        amount: s ? String(s.price_cents / 100) : '',
        paid_on: today,
        method: 'virement',
        reference: '',
    });
    const info = useForm({
        name: cabinet.name,
        city: cabinet.city ?? '',
        phone: cabinet.phone ?? '',
        email: cabinet.email ?? '',
        metier: cabinet.metier,
        extra_modules: cabinet.extra_modules,
    });
    const plan = props.plans.find((p) => p.id === s?.plan_id);
    const metier = props.metiers.find((m) => m.value === info.data.metier);
    const included = [...(plan?.modules ?? []), ...(metier?.modules ?? [])];
    const storageLimit = s?.storage_limit_mb
        ? s.storage_limit_mb * 1024 * 1024
        : null;
    const used = latest ? latest.db_bytes + latest.file_bytes : null;

    return (
        <>
            <Head title={cabinet.name} />
            <div className="flex flex-col gap-4 p-4">
                <Link
                    href="/plateforme/cabinets"
                    className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="size-4" /> {t('Cabinets')}
                </Link>
                <PageHeader
                    title={
                        <span className="flex items-center gap-2">
                            {cabinet.name} {s && <StatePill state={s.state} />}
                        </span>
                    }
                    subtitle={`${t(cabinet.metier_label)} · ${cabinet.city ?? ''} · ${t('créé le :d', { d: day(cabinet.created_at) })}`}
                />
                {cabinet.login_url && (
                    <p className="-mt-2 text-sm text-muted-foreground">
                        {t('Page de connexion du cabinet')} :{' '}
                        <a
                            href={cabinet.login_url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-foreground underline"
                            dir="ltr"
                        >
                            {cabinet.login_url}
                        </a>
                    </p>
                )}

                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Tile
                        label={t('Comptes actifs')}
                        value={`${cabinet.active_users} / ${cabinet.max_users ?? '∞'}`}
                    />
                    <Tile
                        label={t('Données')}
                        value={`${bytes(used)}${storageLimit ? ` / ${bytes(storageLimit)}` : ''}`}
                    />
                    <Tile
                        label={t('Patients')}
                        value={String(latest?.patients_count ?? '—')}
                    />
                    <Tile
                        label={t('Accès')}
                        value={t(ACCESS_LABELS[s?.access ?? 'full'])}
                    />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                    <Panel title={t('Abonnement')}>
                        <form
                            className="grid gap-3 sm:grid-cols-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                sub.put(
                                    `/plateforme/cabinets/${cabinet.id}/abonnement`,
                                    { preserveScroll: true },
                                );
                            }}
                        >
                            <Field label={t('Plan')} error={sub.errors.plan_id}>
                                <NativeSelect
                                    value={sub.data.plan_id}
                                    onChange={(e) =>
                                        sub.setData(
                                            'plan_id',
                                            Number(e.target.value),
                                        )
                                    }
                                >
                                    {props.plans.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name} ·{' '}
                                            {p.max_users
                                                ? t(':n comptes', {
                                                      n: p.max_users,
                                                  })
                                                : t('comptes illimités')}
                                        </option>
                                    ))}
                                </NativeSelect>
                            </Field>
                            <Field
                                label={t('Facturation')}
                                error={sub.errors.billing_cycle}
                            >
                                <NativeSelect
                                    value={sub.data.billing_cycle}
                                    onChange={(e) =>
                                        sub.setData(
                                            'billing_cycle',
                                            e.target.value,
                                        )
                                    }
                                >
                                    {Object.entries(CYCLE_LABELS).map(
                                        ([k, v]) => (
                                            <option key={k} value={k}>
                                                {t(v)}
                                            </option>
                                        ),
                                    )}
                                </NativeSelect>
                            </Field>
                            <Field
                                label={t('Statut')}
                                error={sub.errors.status}
                            >
                                <NativeSelect
                                    value={sub.data.status}
                                    onChange={(e) =>
                                        sub.setData('status', e.target.value)
                                    }
                                >
                                    {props.statuses.map((k) => (
                                        <option key={k} value={k}>
                                            {t(STATUS_LABELS[k] ?? k)}
                                        </option>
                                    ))}
                                </NativeSelect>
                            </Field>
                            <Field
                                label={t("Payé jusqu'au")}
                                error={sub.errors.current_period_end}
                            >
                                <Input
                                    type="date"
                                    value={sub.data.current_period_end}
                                    onChange={(e) =>
                                        sub.setData(
                                            'current_period_end',
                                            e.target.value,
                                        )
                                    }
                                />
                            </Field>
                            <Field
                                label={t('Jours de grâce (vide = défaut)')}
                                error={sub.errors.grace_days}
                            >
                                <Input
                                    type="number"
                                    min={0}
                                    max={60}
                                    value={sub.data.grace_days}
                                    onChange={(e) =>
                                        sub.setData(
                                            'grace_days',
                                            e.target.value === ''
                                                ? ''
                                                : Number(e.target.value),
                                        )
                                    }
                                />
                            </Field>
                            <div className="text-sm text-muted-foreground sm:self-end">
                                {s &&
                                    t("Grâce jusqu'au :d", {
                                        d: day(s.grace_ends_on),
                                    })}
                            </div>
                            <Field
                                label={t('Notes internes')}
                                error={sub.errors.notes}
                                className="sm:col-span-2"
                            >
                                <Textarea
                                    rows={2}
                                    value={sub.data.notes}
                                    onChange={(e) =>
                                        sub.setData('notes', e.target.value)
                                    }
                                />
                            </Field>
                            <div className="flex justify-end sm:col-span-2">
                                <Button type="submit" disabled={sub.processing}>
                                    {t('Enregistrer')}
                                </Button>
                            </div>
                        </form>
                    </Panel>

                    <Panel title={t('Paiements reçus')}>
                        {s && (
                            <form
                                className="mb-4 grid gap-3 sm:grid-cols-2 sm:items-end"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    pay.transform((d) => ({
                                        amount_cents: toCents(d.amount),
                                        paid_on: d.paid_on,
                                        method: d.method,
                                        reference: d.reference,
                                    }));
                                    pay.post(
                                        `/plateforme/cabinets/${cabinet.id}/paiements`,
                                        {
                                            preserveScroll: true,
                                            onSuccess: () =>
                                                pay.reset('reference'),
                                        },
                                    );
                                }}
                            >
                                <Field
                                    label={t('Montant (MAD)')}
                                    error={
                                        (
                                            pay.errors as Record<
                                                string,
                                                string | undefined
                                            >
                                        ).amount_cents
                                    }
                                >
                                    <Input
                                        inputMode="decimal"
                                        dir="ltr"
                                        value={pay.data.amount}
                                        onChange={(e) =>
                                            pay.setData(
                                                'amount',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field
                                    label={t('Date')}
                                    error={pay.errors.paid_on}
                                >
                                    <Input
                                        type="date"
                                        value={pay.data.paid_on}
                                        onChange={(e) =>
                                            pay.setData(
                                                'paid_on',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field
                                    label={t('Mode')}
                                    error={pay.errors.method}
                                >
                                    <NativeSelect
                                        value={pay.data.method}
                                        onChange={(e) =>
                                            pay.setData(
                                                'method',
                                                e.target.value,
                                            )
                                        }
                                    >
                                        {props.methods.map((m) => (
                                            <option key={m} value={m}>
                                                {t(
                                                    PAYMENT_METHOD_LABELS[m] ??
                                                        m,
                                                )}
                                            </option>
                                        ))}
                                    </NativeSelect>
                                </Field>
                                <Field
                                    label={t('Référence')}
                                    error={pay.errors.reference}
                                >
                                    <Input
                                        value={pay.data.reference}
                                        onChange={(e) =>
                                            pay.setData(
                                                'reference',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Button type="submit" disabled={pay.processing}>
                                    {t('Ajouter')}
                                </Button>
                            </form>
                        )}
                        <p className="mb-2 text-xs text-muted-foreground">
                            {t(
                                "Chaque paiement prolonge l'abonnement d'une période (un mois ou un an).",
                            )}
                        </p>
                        {!s || s.payments.length === 0 ? (
                            <Empty>{t('Aucun paiement enregistré.')}</Empty>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="text-xs text-muted-foreground">
                                    <tr className="border-b">
                                        <th className="py-2 text-start font-medium">
                                            {t('Date')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Période')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Mode')}
                                        </th>
                                        <th className="py-2 text-end font-medium">
                                            {t('Montant')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {s.payments.map((p) => (
                                        <tr
                                            key={p.id}
                                            className="border-b last:border-0"
                                        >
                                            <td className="py-2">
                                                {day(p.paid_on)}
                                            </td>
                                            <td className="py-2">
                                                {day(p.period_start)} →{' '}
                                                {day(p.period_end)}
                                            </td>
                                            <td className="py-2">
                                                {t(
                                                    PAYMENT_METHOD_LABELS[
                                                        p.method
                                                    ] ?? p.method,
                                                )}{' '}
                                                {p.reference && (
                                                    <span className="text-muted-foreground">
                                                        · {p.reference}
                                                    </span>
                                                )}
                                            </td>
                                            <td
                                                className="py-2 text-end"
                                                dir="ltr"
                                            >
                                                {money(p.amount_cents)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </Panel>
                </div>

                <Panel title={t('Cabinet et modules')}>
                    <form
                        className="grid gap-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            info.transform((d) => ({
                                ...d,
                                extra_modules: d.extra_modules.filter(
                                    (m) => !included.includes(m),
                                ),
                            }));
                            info.put(`/plateforme/cabinets/${cabinet.id}`, {
                                preserveScroll: true,
                            });
                        }}
                    >
                        <div className="grid gap-3 sm:grid-cols-5">
                            <Field
                                label={t('Nom du cabinet')}
                                error={info.errors.name}
                                required
                            >
                                <Input
                                    value={info.data.name}
                                    onChange={(e) =>
                                        info.setData('name', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                label={t('Métier')}
                                error={info.errors.metier}
                            >
                                <NativeSelect
                                    value={info.data.metier}
                                    onChange={(e) =>
                                        info.setData('metier', e.target.value)
                                    }
                                >
                                    {props.metiers.map((m) => (
                                        <option key={m.value} value={m.value}>
                                            {t(m.label)}
                                        </option>
                                    ))}
                                </NativeSelect>
                            </Field>
                            <Field label={t('Ville')} error={info.errors.city}>
                                <Input
                                    value={info.data.city}
                                    onChange={(e) =>
                                        info.setData('city', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                label={t('Téléphone')}
                                error={info.errors.phone}
                            >
                                <Input
                                    dir="ltr"
                                    value={info.data.phone}
                                    onChange={(e) =>
                                        info.setData('phone', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                label={t('E-mail du cabinet')}
                                error={info.errors.email}
                            >
                                <Input
                                    type="email"
                                    dir="ltr"
                                    value={info.data.email}
                                    onChange={(e) =>
                                        info.setData('email', e.target.value)
                                    }
                                />
                            </Field>
                        </div>
                        <ModulePicker
                            modules={props.modules}
                            included={included}
                            value={info.data.extra_modules}
                            onChange={(v) => info.setData('extra_modules', v)}
                        />
                        <div className="flex justify-end">
                            <Button type="submit" disabled={info.processing}>
                                {t('Enregistrer')}
                            </Button>
                        </div>
                    </form>
                </Panel>

                <Panel title={t('Comptes du cabinet')}>
                    <p className="mb-2 text-xs text-muted-foreground">
                        {t(
                            "Mot de passe oublié : envoyez le lien de réinitialisation à l'adresse du compte. Vous ne voyez jamais le mot de passe.",
                        )}
                    </p>
                    <table className="w-full text-sm">
                        <thead className="text-xs text-muted-foreground">
                            <tr className="border-b">
                                <th className="py-2 text-start font-medium">
                                    {t('Nom')}
                                </th>
                                <th className="py-2 text-start font-medium">
                                    {t('Rôle')}
                                </th>
                                <th className="py-2 text-start font-medium">
                                    {t('Dernière connexion')}
                                </th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {members.map((m) => (
                                <tr
                                    key={m.user_id}
                                    className={`border-b last:border-0 ${m.is_active ? '' : 'text-muted-foreground'}`}
                                >
                                    <td className="py-2">
                                        <div className="flex items-center gap-1 font-medium">
                                            {m.name}{' '}
                                            {m.two_factor && (
                                                <ShieldCheck
                                                    className="size-4 text-emerald-600"
                                                    aria-label={t(
                                                        'Double authentification active',
                                                    )}
                                                />
                                            )}
                                        </div>
                                        <div
                                            className="text-xs text-muted-foreground"
                                            dir="ltr"
                                        >
                                            {m.email}
                                        </div>
                                    </td>
                                    <td className="py-2">
                                        {t(m.role_label)}{' '}
                                        {!m.is_active && `· ${t('désactivé')}`}
                                    </td>
                                    <td className="py-2">
                                        {m.last_login_at
                                            ? formatDateTime(
                                                  m.last_login_at,
                                                  TZ,
                                              )
                                            : '—'}
                                    </td>
                                    <td className="py-2 text-end">
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                router.post(
                                                    `/plateforme/cabinets/${cabinet.id}/membres/${m.user_id}/lien-mot-de-passe`,
                                                    {},
                                                    { preserveScroll: true },
                                                )
                                            }
                                        >
                                            <KeyRound className="size-4" />{' '}
                                            {t(
                                                'Envoyer un lien de mot de passe',
                                            )}
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Panel>

                <Panel
                    title={t('Volume des données')}
                    actions={
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                router.post(
                                    `/plateforme/cabinets/${cabinet.id}/mesure`,
                                    {},
                                    { preserveScroll: true },
                                )
                            }
                        >
                            <RefreshCw className="size-4" />{' '}
                            {t('Mesurer maintenant')}
                        </Button>
                    }
                >
                    <p className="mb-2 text-xs text-muted-foreground">
                        {t(
                            'Mesure automatique chaque nuit. Seuls des totaux sont relevés, jamais le contenu des dossiers.',
                        )}
                    </p>
                    {usages.length === 0 ? (
                        <Empty>{t('Pas encore de mesure.')}</Empty>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="text-xs text-muted-foreground">
                                <tr className="border-b">
                                    <th className="py-2 text-start font-medium">
                                        {t('Date')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Base de données')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Fichiers')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Patients')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Consultations')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Documents')}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {usages.map((u) => (
                                    <tr
                                        key={u.measured_at}
                                        className="border-b last:border-0"
                                    >
                                        <td className="py-2">
                                            {formatDateTime(u.measured_at, TZ)}
                                        </td>
                                        <td className="py-2 text-end" dir="ltr">
                                            {bytes(u.db_bytes)}
                                        </td>
                                        <td className="py-2 text-end" dir="ltr">
                                            {bytes(u.file_bytes)}
                                        </td>
                                        <td className="py-2 text-end">
                                            {u.patients_count}
                                        </td>
                                        <td className="py-2 text-end">
                                            {u.consultations_count}
                                        </td>
                                        <td className="py-2 text-end">
                                            {u.documents_count}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </Panel>
            </div>
        </>
    );
}

function Tile({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-xl border bg-card p-4 shadow-xs">
            <div className="text-lg font-semibold" dir="ltr">
                {value}
            </div>
            <div className="text-xs text-muted-foreground">{label}</div>
        </div>
    );
}
