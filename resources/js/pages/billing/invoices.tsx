import { Head, Link, router } from '@inertiajs/react';
import { Printer, Search } from 'lucide-react';
import { useState } from 'react';
import {
    Empty,
    NativeSelect,
    PageHeader,
    StatusPill,
} from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import { formatDateTime, money, useTimezone } from '@/lib/format';
import { INVOICE_STATUS_LABELS, useT } from '@/lib/i18n';
import type { InvoiceSummary, Paginated } from '@/types/gesdoc';

type Props = {
    invoices: Paginated<InvoiceSummary>;
    filters: { status?: string; q?: string; tiers?: string };
    claimTotals: Record<string, { count: number; cents: number }>;
};

const CLAIM_LABELS: Record<string, string> = {
    to_send: 'À envoyer',
    sent: 'Envoyée',
    paid: 'Payée par l’organisme',
    rejected: 'Rejetée',
};

const today = () => new Date().toLocaleDateString('en-CA');

export default function Invoices({ invoices, filters, claimTotals }: Props) {
    const t = useT();
    const tz = useTimezone();
    const can = useCan();
    const [q, setQ] = useState(filters.q ?? '');
    const go = (params: Record<string, string | undefined>) =>
        router.get(
            '/factures',
            { ...filters, ...params },
            { preserveState: true, replace: true },
        );

    const cancel = (i: InvoiceSummary) => {
        const reason = window.prompt(
            t("Motif d'annulation de :n (un avoir sera créé) :", {
                n: i.number,
            }),
        );
        if (reason) {
            router.post(
                `/factures/${i.id}/cancel`,
                { reason },
                { preserveScroll: true },
            );
        }
    };

    const claim = (i: InvoiceSummary, action: 'sent' | 'paid' | 'rejected') => {
        let payload: Record<string, unknown> = { action, date: today() };
        if (action === 'sent') {
            const reference = window.prompt(
                t('Référence du bordereau d’envoi (facultatif) :'),
            );
            if (reference === null) {
                return;
            }
            payload = { ...payload, reference: reference || null };
        } else if (action === 'paid') {
            const amount = window.prompt(
                t('Montant reçu de l’organisme (MAD) :'),
                String((i.organism_share_cents ?? 0) / 100),
            );
            if (amount === null) {
                return;
            }
            payload = {
                ...payload,
                amount_cents: Math.round(
                    parseFloat(amount.replace(',', '.')) * 100,
                ),
            };
        } else {
            const note = window.prompt(
                t('Motif du rejet (le patient devra régler la totalité) :'),
            );
            if (!note) {
                return;
            }
            payload = { ...payload, note };
        }
        router.post(`/factures/${i.id}/organisme`, payload as never, {
            preserveScroll: true,
            onError: (e) => window.alert(Object.values(e)[0] as string),
        });
    };

    // The insurer's share and its follow-up, in its own column or under the patient.
    const claimCell = (i: InvoiceSummary) =>
        i.claim_status ? (
            <div className="grid justify-items-start gap-0.5">
                <span className="tabular-nums">
                    {money(i.organism_share_cents ?? 0)} · {i.organism}
                </span>
                <span className="text-xs text-muted-foreground">
                    {t(CLAIM_LABELS[i.claim_status] ?? i.claim_status)}
                    {i.claim_status === 'paid' &&
                        i.organism_paid_cents != null &&
                        ` (${money(i.organism_paid_cents)})`}
                </span>
                {i.status !== 'cancelled' &&
                    can('billing.write') &&
                    ['to_send', 'sent'].includes(i.claim_status) && (
                        <span className="flex flex-wrap gap-1">
                            {i.claim_status === 'to_send' && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2 text-xs"
                                    onClick={() => claim(i, 'sent')}
                                >
                                    {t('Envoyée')}
                                </Button>
                            )}
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => claim(i, 'paid')}
                            >
                                {t('Payée')}
                            </Button>
                            <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                                onClick={() => claim(i, 'rejected')}
                            >
                                {t('Rejetée')}
                            </Button>
                        </span>
                    )}
            </div>
        ) : null;

    const statusPill = (i: InvoiceSummary) => (
        <StatusPill
            status={i.status}
            label={t(INVOICE_STATUS_LABELS[i.status] ?? i.status)}
        />
    );

    return (
        <>
            <Head title={t("Notes d'honoraires")} />
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-4 md:p-5">
                <PageHeader
                    title={t("Notes d'honoraires")}
                    subtitle={t(':n note(s)', { n: invoices.total })}
                />
                <div className="flex flex-wrap gap-2">
                    <form
                        role="search"
                        className="relative w-full sm:w-72"
                        onSubmit={(e) => {
                            e.preventDefault();
                            go({ q: q || undefined });
                        }}
                    >
                        <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            className="ps-8"
                            aria-label={t('N° ou nom du patient')}
                            placeholder={t('N° ou nom du patient')}
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                        />
                    </form>
                    <NativeSelect
                        className="w-full sm:w-52"
                        aria-label={t('Statut')}
                        value={filters.status ?? ''}
                        onChange={(e) =>
                            go({ status: e.target.value || undefined })
                        }
                    >
                        <option value="">{t('Tous les statuts')}</option>
                        {Object.entries(INVOICE_STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                                {t(v)}
                            </option>
                        ))}
                    </NativeSelect>
                    <NativeSelect
                        className="w-full sm:w-56"
                        aria-label={t('Part organisme')}
                        value={filters.tiers ?? ''}
                        onChange={(e) =>
                            go({ tiers: e.target.value || undefined })
                        }
                    >
                        <option value="">{t('Tiers payant : tout')}</option>
                        <option value="all">
                            {t('Tiers payant uniquement')}
                        </option>
                        {Object.entries(CLAIM_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                                {t(v)}
                            </option>
                        ))}
                    </NativeSelect>
                </div>
                {(claimTotals.to_send || claimTotals.sent) && (
                    <div className="flex flex-wrap gap-2 text-sm">
                        {(['to_send', 'sent'] as const)
                            .filter((k) => claimTotals[k])
                            .map((k) => (
                                <button
                                    key={k}
                                    type="button"
                                    aria-pressed={filters.tiers === k}
                                    data-tone={
                                        k === 'to_send' ? 'pay' : 'waiting'
                                    }
                                    className="rounded-lg border border-s-4 border-(--tone) bg-card px-3 py-2 text-start shadow-xs hover:bg-muted aria-pressed:bg-accent"
                                    onClick={() => go({ tiers: k })}
                                >
                                    <div className="text-xs text-muted-foreground">
                                        {t(
                                            k === 'to_send'
                                                ? 'Parts organisme à envoyer'
                                                : 'Parts organisme en attente de paiement',
                                        )}
                                    </div>
                                    <div className="text-base font-semibold tabular-nums">
                                        {money(claimTotals[k].cents)} ·{' '}
                                        {t(':n note(s)', {
                                            n: claimTotals[k].count,
                                        })}
                                    </div>
                                </button>
                            ))}
                    </div>
                )}
                <div className="min-w-0 overflow-hidden rounded-lg border bg-card shadow-xs">
                    {invoices.data.length === 0 ? (
                        <div className="p-4">
                            <Empty>{t('Aucune note.')}</Empty>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="gd-table">
                                <thead>
                                    <tr>
                                        <th className="hidden md:table-cell">
                                            {t('N°')}
                                        </th>
                                        <th className="hidden md:table-cell">
                                            {t('Date')}
                                        </th>
                                        <th>{t('Patient')}</th>
                                        <th className="hidden text-end! sm:table-cell">
                                            {t('Total')}
                                        </th>
                                        <th className="hidden text-end! xl:table-cell">
                                            {t('Payé')}
                                        </th>
                                        <th className="text-end!">
                                            {t('Reste')}
                                        </th>
                                        <th className="hidden 2xl:table-cell">
                                            {t('Part organisme')}
                                        </th>
                                        <th className="hidden sm:table-cell">
                                            {t('Statut')}
                                        </th>
                                        <th />
                                    </tr>
                                </thead>
                                <tbody>
                                    {invoices.data.map((i) => (
                                        <tr key={i.id}>
                                            <td className="hidden font-medium whitespace-nowrap tabular-nums md:table-cell">
                                                {i.number}
                                            </td>
                                            <td className="hidden whitespace-nowrap text-muted-foreground tabular-nums md:table-cell">
                                                {formatDateTime(
                                                    i.issued_at,
                                                    tz,
                                                )}
                                            </td>
                                            <td>
                                                {i.patient && (
                                                    <Link
                                                        className="font-semibold hover:underline"
                                                        href={`/patients/${i.patient.id}`}
                                                    >
                                                        <bdi>
                                                            {
                                                                i.patient
                                                                    .full_name
                                                            }
                                                        </bdi>
                                                    </Link>
                                                )}
                                                <div className="text-xs text-muted-foreground tabular-nums md:hidden">
                                                    {i.number} ·{' '}
                                                    {formatDateTime(
                                                        i.issued_at,
                                                        tz,
                                                    )}
                                                </div>
                                                <div className="mt-1 sm:hidden">
                                                    {statusPill(i)}
                                                </div>
                                                {i.claim_status && (
                                                    <div className="mt-1 2xl:hidden">
                                                        {claimCell(i)}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="hidden text-end whitespace-nowrap tabular-nums sm:table-cell">
                                                {money(i.total_cents)}
                                            </td>
                                            <td className="hidden text-end whitespace-nowrap tabular-nums xl:table-cell">
                                                {money(i.paid_cents)}
                                            </td>
                                            <td
                                                className={`text-end whitespace-nowrap tabular-nums ${i.due_cents > 0 && i.status !== 'cancelled' ? 'font-semibold text-(--st-missed)' : 'text-muted-foreground'}`}
                                                data-tone="missed"
                                            >
                                                {money(i.due_cents)}
                                            </td>
                                            <td className="hidden 2xl:table-cell">
                                                {claimCell(i) ?? (
                                                    <span className="text-muted-foreground">
                                                        —
                                                    </span>
                                                )}
                                            </td>
                                            <td className="hidden sm:table-cell">
                                                {statusPill(i)}
                                            </td>
                                            <td>
                                                <div className="flex flex-col items-end gap-1 sm:flex-row sm:justify-end">
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-7 px-2"
                                                        asChild
                                                    >
                                                        <a
                                                            href={`/factures/${i.id}/print`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            aria-label={t(
                                                                'Imprimer',
                                                            )}
                                                        >
                                                            <Printer className="size-4" />
                                                            <span className="hidden 2xl:inline">
                                                                {t('Imprimer')}
                                                            </span>
                                                        </a>
                                                    </Button>
                                                    {i.status !== 'cancelled' &&
                                                        can(
                                                            'billing.write',
                                                        ) && (
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                className="h-7 px-2 text-destructive hover:text-destructive"
                                                                onClick={() =>
                                                                    cancel(i)
                                                                }
                                                            >
                                                                {t('Annuler')}
                                                            </Button>
                                                        )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {invoices.last_page > 1 && (
                        <nav className="flex flex-wrap gap-1 border-t p-3">
                            {invoices.links.map((l, idx) =>
                                l.url ? (
                                    <Link
                                        key={idx}
                                        href={l.url}
                                        preserveState
                                        aria-current={
                                            l.active ? 'page' : undefined
                                        }
                                        className={`rounded-md px-2.5 py-1 text-sm ${l.active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                                    >
                                        <span
                                            dangerouslySetInnerHTML={{
                                                __html: l.label,
                                            }}
                                        />
                                    </Link>
                                ) : null,
                            )}
                        </nav>
                    )}
                </div>
            </div>
        </>
    );
}

Invoices.layout = {
    breadcrumbs: [
        { title: 'Caisse', href: '/caisse' },
        { title: "Notes d'honoraires", href: '/factures' },
    ],
};
