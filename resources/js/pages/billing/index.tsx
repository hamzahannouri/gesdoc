import { Head, Link, router } from '@inertiajs/react';
import { AlertTriangle, Lock, Printer, Unlock, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Empty, Field, PageHeader, Panel } from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import {
    formatDateTime,
    formatTime,
    money,
    toCents,
    useTimezone,
} from '@/lib/format';
import { METHOD_LABELS, useT } from '@/lib/i18n';
import type { CashSessionInfo, InvoiceSummary } from '@/types/gesdoc';

type Props = {
    session: CashSessionInfo | null;
    toBill: {
        patient: { id: number; file_number: string; full_name: string };
        doctor: string | null;
        count: number;
        total_cents: number;
        since: string;
    }[];
    freeAlerts: {
        id: number;
        patient: { id: number; full_name: string; file_number: string };
        doctor: string | null;
        closed_at: string;
    }[];
    unpaid: InvoiceSummary[];
    todayPayments: {
        id: number;
        amount_cents: number;
        method: string;
        reference: string | null;
        is_regularization: boolean;
        paid_at: string;
        invoice: string | null;
        patient: string | null;
    }[];
    recentSessions: CashSessionInfo[];
};

export default function BillingIndex({
    session,
    toBill,
    freeAlerts,
    unpaid,
    todayPayments,
    recentSessions,
}: Props) {
    const t = useT();
    const tz = useTimezone();
    const can = useCan();
    const [openFloat, setOpenFloat] = useState('0');
    const [closeOpen, setCloseOpen] = useState(false);
    const [counted, setCounted] = useState('');
    const [reason, setReason] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});

    const difference =
        counted === '' || !session
            ? null
            : toCents(counted) - session.expected_cash_cents;

    const closeSession = () => {
        if (!session) {
            return;
        }
        router.post(
            `/caisse/sessions/${session.id}/close`,
            {
                counted_cash_cents: toCents(counted),
                difference_reason: reason || null,
            },
            {
                onSuccess: () => setCloseOpen(false),
                onError: (e) => setErrors(e as Record<string, string>),
            },
        );
    };

    return (
        <>
            <Head title={t('Caisse')} />
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-4 md:p-5">
                <PageHeader
                    title={t('Caisse')}
                    actions={
                        <Button variant="outline" asChild>
                            <Link href="/factures">
                                {t("Toutes les notes d'honoraires")}
                            </Link>
                        </Button>
                    }
                />

                <Panel
                    flush={!!session}
                    title={
                        <span
                            className="gd-pill"
                            data-tone={session ? 'done' : 'planned'}
                        >
                            {session
                                ? t('Caisse ouverte depuis :h', {
                                      h: formatTime(session.opened_at, tz),
                                  })
                                : t('Caisse fermée')}
                        </span>
                    }
                    actions={
                        session &&
                        can('cash.close') && (
                            <Button
                                size="sm"
                                onClick={() => {
                                    setCounted('');
                                    setReason('');
                                    setErrors({});
                                    setCloseOpen(true);
                                }}
                            >
                                <Lock className="size-4" />{' '}
                                {t('Clôturer la caisse')}
                            </Button>
                        )
                    }
                >
                    {session ? (
                        <dl className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 lg:flex">
                            <Stat
                                label={t('Fond de caisse')}
                                value={money(session.opening_float_cents)}
                            />
                            {Object.entries(METHOD_LABELS).map(([k, label]) => (
                                <Stat
                                    key={k}
                                    label={t(label)}
                                    value={money(session.totals[k] ?? 0)}
                                />
                            ))}
                            <Stat
                                label={t('Espèces attendues')}
                                value={money(session.expected_cash_cents)}
                                strong
                            />
                        </dl>
                    ) : can('billing.write') ? (
                        <div className="flex flex-wrap items-end gap-3">
                            <Field label={t('Fond de caisse (MAD)')}>
                                <Input
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    className="w-40"
                                    value={openFloat}
                                    onChange={(e) =>
                                        setOpenFloat(e.target.value)
                                    }
                                />
                            </Field>
                            <Button
                                onClick={() =>
                                    router.post('/caisse/sessions', {
                                        opening_float_cents: toCents(openFloat),
                                    })
                                }
                            >
                                <Unlock className="size-4" />{' '}
                                {t('Ouvrir la caisse')}
                            </Button>
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            {t("La caisse n'est pas ouverte.")}
                        </p>
                    )}
                </Panel>

                {freeAlerts.length > 0 && (
                    <div
                        data-tone="waiting"
                        className="rounded-lg border border-s-4 border-(--tone) bg-card p-3 text-sm"
                    >
                        <div className="flex items-center gap-2 font-semibold text-(--tone)">
                            <AlertTriangle className="size-4 shrink-0" />{' '}
                            {t(
                                'Consultations clôturées sans acte (à vérifier avec le médecin)',
                            )}
                        </div>
                        <ul className="mt-1 list-disc ps-6">
                            {freeAlerts.map((a) => (
                                <li key={a.id}>
                                    <Link
                                        className="underline"
                                        href={`/patients/${a.patient.id}`}
                                    >
                                        <bdi>{a.patient.full_name}</bdi>
                                    </Link>{' '}
                                    · {a.doctor} ·{' '}
                                    {formatDateTime(a.closed_at, tz)}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                    <Panel title={t('À encaisser')} flush={toBill.length > 0}>
                        {toBill.length === 0 ? (
                            <Empty>
                                {t('Aucun acte en attente de facturation.')}
                            </Empty>
                        ) : (
                            <ul className="gd-rows text-sm">
                                {toBill.map((r) => (
                                    <li key={r.patient.id}>
                                        <div className="min-w-40 flex-1">
                                            <div className="font-semibold">
                                                <bdi>{r.patient.full_name}</bdi>
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {r.doctor} ·{' '}
                                                {t(':n acte(s)', {
                                                    n: r.count,
                                                })}{' '}
                                                · {formatTime(r.since, tz)}
                                            </div>
                                        </div>
                                        <span className="ms-auto text-base font-semibold tabular-nums">
                                            {money(r.total_cents)}
                                        </span>
                                        {can('billing.write') && (
                                            <Button size="sm" asChild>
                                                <Link
                                                    href={`/caisse/patients/${r.patient.id}`}
                                                >
                                                    <Wallet className="size-4" />{' '}
                                                    {t('Encaisser')}
                                                </Link>
                                            </Button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>
                    <Panel title={t('Impayés')} flush={unpaid.length > 0}>
                        {unpaid.length === 0 ? (
                            <Empty>{t('Aucun impayé.')}</Empty>
                        ) : (
                            <ul className="gd-rows text-sm">
                                {unpaid.map((i) => (
                                    <li key={i.id}>
                                        <div className="min-w-36 flex-1">
                                            <div className="font-semibold">
                                                <bdi>
                                                    {i.patient?.full_name}
                                                </bdi>
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {i.number} ·{' '}
                                                {formatDateTime(
                                                    i.issued_at,
                                                    tz,
                                                )}
                                            </div>
                                        </div>
                                        <span className="ms-auto font-semibold text-(--st-missed) tabular-nums">
                                            {money(i.due_cents)}
                                        </span>
                                        {can('billing.write') && i.patient && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                asChild
                                            >
                                                <Link
                                                    href={`/caisse/patients/${i.patient.id}`}
                                                >
                                                    {t('Régler')}
                                                </Link>
                                            </Button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>
                    <Panel
                        title={t('Encaissements de la session')}
                        flush={todayPayments.length > 0}
                    >
                        {todayPayments.length === 0 ? (
                            <Empty>{t('Aucun encaissement.')}</Empty>
                        ) : (
                            <ul className="gd-rows text-sm">
                                {todayPayments.map((p) => (
                                    <li key={p.id}>
                                        <span className="w-12 text-muted-foreground tabular-nums">
                                            {formatTime(p.paid_at, tz)}
                                        </span>
                                        <span className="min-w-32 flex-1">
                                            <bdi className="font-medium">
                                                {p.patient}
                                            </bdi>{' '}
                                            <span className="text-xs text-muted-foreground">
                                                {p.invoice}
                                            </span>
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            {t(
                                                METHOD_LABELS[p.method] ??
                                                    p.method,
                                            )}
                                        </span>
                                        <span
                                            className={`ms-auto font-semibold tabular-nums ${p.amount_cents < 0 ? 'text-(--st-missed)' : ''}`}
                                        >
                                            {money(p.amount_cents)}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>
                    <Panel
                        title={t('Clôtures précédentes')}
                        flush={recentSessions.length > 0}
                    >
                        {recentSessions.length === 0 ? (
                            <Empty>{t('Aucune clôture.')}</Empty>
                        ) : (
                            <ul className="gd-rows text-sm">
                                {recentSessions.map((s) => (
                                    <li key={s.id}>
                                        <span className="flex-1">
                                            {formatDateTime(s.closed_at, tz)}
                                        </span>
                                        {s.difference_cents ? (
                                            <span
                                                className="gd-pill"
                                                data-tone="missed"
                                            >
                                                {t('écart')}{' '}
                                                {money(s.difference_cents)}
                                            </span>
                                        ) : null}
                                        <span className="font-semibold tabular-nums">
                                            {money(
                                                Object.values(
                                                    s.totals ?? {},
                                                ).reduce((a, b) => a + b, 0),
                                            )}
                                        </span>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="size-8"
                                            asChild
                                        >
                                            <a
                                                href={`/caisse/sessions/${s.id}/print`}
                                                target="_blank"
                                                rel="noreferrer"
                                                title={t('Imprimer')}
                                                aria-label={t('Imprimer')}
                                            >
                                                <Printer className="size-4" />
                                            </a>
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>
                </div>
            </div>

            <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('Clôturer la caisse')}</DialogTitle>
                    </DialogHeader>
                    {session && (
                        <div className="grid gap-3 text-sm">
                            <p className="rounded-md bg-muted px-3 py-2">
                                {t('Espèces attendues')} :{' '}
                                <strong className="text-lg tabular-nums">
                                    {money(session.expected_cash_cents)}
                                </strong>{' '}
                                <span className="text-muted-foreground">
                                    ({t('fond de caisse inclus')})
                                </span>
                            </p>
                            <Field
                                label={t('Espèces comptées (MAD)')}
                                error={errors.counted_cash_cents}
                                required
                            >
                                <Input
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    autoFocus
                                    value={counted}
                                    onChange={(e) => setCounted(e.target.value)}
                                />
                            </Field>
                            {difference !== null && difference !== 0 && (
                                <>
                                    <p
                                        role="status"
                                        data-tone={
                                            difference < 0 ? 'missed' : 'pay'
                                        }
                                        className="rounded-md border border-(--tone) px-3 py-2 font-semibold text-(--tone) tabular-nums"
                                    >
                                        {t('Écart')} : {money(difference)}
                                    </p>
                                    <Field
                                        label={t("Motif de l'écart")}
                                        error={errors.difference_reason}
                                        required
                                    >
                                        <Input
                                            value={reason}
                                            onChange={(e) =>
                                                setReason(e.target.value)
                                            }
                                        />
                                    </Field>
                                </>
                            )}
                        </div>
                    )}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setCloseOpen(false)}
                        >
                            {t('Annuler')}
                        </Button>
                        <Button
                            disabled={counted === ''}
                            onClick={closeSession}
                        >
                            {t('Clôturer et imprimer')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function Stat({
    label,
    value,
    strong,
}: {
    label: string;
    value: string;
    strong?: boolean;
}) {
    return (
        <div
            className={`flex-1 px-4 py-2.5 ${strong ? 'col-span-2 bg-accent text-accent-foreground sm:col-span-1' : 'bg-card'}`}
        >
            <dt
                className={`text-xs ${strong ? 'font-semibold' : 'text-muted-foreground'}`}
            >
                {label}
            </dt>
            <dd
                className={`font-semibold tabular-nums ${strong ? 'text-xl' : 'text-base'}`}
            >
                {value}
            </dd>
        </div>
    );
}

BillingIndex.layout = { breadcrumbs: [{ title: 'Caisse', href: '/caisse' }] };
