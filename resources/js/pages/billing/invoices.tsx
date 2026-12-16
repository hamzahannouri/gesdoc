import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import {
    Empty,
    NativeSelect,
    PageHeader,
    Panel,
    StatusPill,
} from '@/components/gesdoc/fields';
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

    return (
        <>
            <Head title={t("Notes d'honoraires")} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t("Notes d'honoraires")}
                    subtitle={t(':n note(s)', { n: invoices.total })}
                />
                <div className="flex flex-wrap gap-3">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            go({ q: q || undefined });
                        }}
                    >
                        <Input
                            className="w-72"
                            placeholder={t('N° ou nom du patient')}
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                        />
                    </form>
                    <NativeSelect
                        className="w-52"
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
                        className="w-56"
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
                    <div className="flex flex-wrap gap-3 text-sm">
                        {(['to_send', 'sent'] as const)
                            .filter((k) => claimTotals[k])
                            .map((k) => (
                                <button
                                    key={k}
                                    type="button"
                                    className="rounded-md border px-3 py-2 text-start hover:bg-muted"
                                    onClick={() => go({ tiers: k })}
                                >
                                    <div className="text-xs text-muted-foreground">
                                        {t(
                                            k === 'to_send'
                                                ? 'Parts organisme à envoyer'
                                                : 'Parts organisme en attente de paiement',
                                        )}
                                    </div>
                                    <div className="font-semibold tabular-nums">
                                        {money(claimTotals[k].cents)} ·{' '}
                                        {t(':n note(s)', {
                                            n: claimTotals[k].count,
                                        })}
                                    </div>
                                </button>
                            ))}
                    </div>
                )}
                <Panel>
                    {invoices.data.length === 0 ? (
                        <Empty>{t('Aucune note.')}</Empty>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="text-xs text-muted-foreground">
                                    <tr className="border-b">
                                        <th className="py-2 text-start font-medium">
                                            {t('N°')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Date')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Patient')}
                                        </th>
                                        <th className="py-2 text-end font-medium">
                                            {t('Total')}
                                        </th>
                                        <th className="py-2 text-end font-medium">
                                            {t('Payé')}
                                        </th>
                                        <th className="py-2 text-end font-medium">
                                            {t('Reste')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Part organisme')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Statut')}
                                        </th>
                                        <th />
                                    </tr>
                                </thead>
                                <tbody>
                                    {invoices.data.map((i) => (
                                        <tr
                                            key={i.id}
                                            className="border-b last:border-0"
                                        >
                                            <td className="py-2 tabular-nums">
                                                {i.number}
                                            </td>
                                            <td className="py-2">
                                                {formatDateTime(
                                                    i.issued_at,
                                                    tz,
                                                )}
                                            </td>
                                            <td className="py-2">
                                                {i.patient && (
                                                    <Link
                                                        className="hover:underline"
                                                        href={`/patients/${i.patient.id}`}
                                                    >
                                                        {i.patient.full_name}
                                                    </Link>
                                                )}
                                            </td>
                                            <td className="py-2 text-end tabular-nums">
                                                {money(i.total_cents)}
                                            </td>
                                            <td className="py-2 text-end tabular-nums">
                                                {money(i.paid_cents)}
                                            </td>
                                            <td className="py-2 text-end tabular-nums">
                                                {money(i.due_cents)}
                                            </td>
                                            <td className="py-2">
                                                {i.claim_status ? (
                                                    <div className="grid gap-0.5">
                                                        <span className="tabular-nums">
                                                            {money(
                                                                i.organism_share_cents ??
                                                                    0,
                                                            )}{' '}
                                                            · {i.organism}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            {t(
                                                                CLAIM_LABELS[
                                                                    i
                                                                        .claim_status
                                                                ] ??
                                                                    i.claim_status,
                                                            )}
                                                            {i.claim_status ===
                                                                'paid' &&
                                                                i.organism_paid_cents !=
                                                                    null &&
                                                                ` (${money(i.organism_paid_cents)})`}
                                                        </span>
                                                        {i.status !==
                                                            'cancelled' &&
                                                            can(
                                                                'billing.write',
                                                            ) &&
                                                            [
                                                                'to_send',
                                                                'sent',
                                                            ].includes(
                                                                i.claim_status,
                                                            ) && (
                                                                <span className="flex gap-2 text-xs">
                                                                    {i.claim_status ===
                                                                        'to_send' && (
                                                                        <button
                                                                            type="button"
                                                                            className="text-primary underline"
                                                                            onClick={() =>
                                                                                claim(
                                                                                    i,
                                                                                    'sent',
                                                                                )
                                                                            }
                                                                        >
                                                                            {t(
                                                                                'Envoyée',
                                                                            )}
                                                                        </button>
                                                                    )}
                                                                    <button
                                                                        type="button"
                                                                        className="text-primary underline"
                                                                        onClick={() =>
                                                                            claim(
                                                                                i,
                                                                                'paid',
                                                                            )
                                                                        }
                                                                    >
                                                                        {t(
                                                                            'Payée',
                                                                        )}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className="text-destructive underline"
                                                                        onClick={() =>
                                                                            claim(
                                                                                i,
                                                                                'rejected',
                                                                            )
                                                                        }
                                                                    >
                                                                        {t(
                                                                            'Rejetée',
                                                                        )}
                                                                    </button>
                                                                </span>
                                                            )}
                                                    </div>
                                                ) : (
                                                    <span className="text-muted-foreground">
                                                        —
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2">
                                                <StatusPill
                                                    status={i.status}
                                                    label={t(
                                                        INVOICE_STATUS_LABELS[
                                                            i.status
                                                        ] ?? i.status,
                                                    )}
                                                />
                                            </td>
                                            <td className="py-2 text-end whitespace-nowrap">
                                                <a
                                                    className="text-primary underline"
                                                    href={`/factures/${i.id}/print`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                >
                                                    {t('Imprimer')}
                                                </a>
                                                {i.status !== 'cancelled' &&
                                                    can('billing.write') && (
                                                        <button
                                                            type="button"
                                                            className="ms-3 text-destructive underline"
                                                            onClick={() =>
                                                                cancel(i)
                                                            }
                                                        >
                                                            {t('Annuler')}
                                                        </button>
                                                    )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {invoices.last_page > 1 && (
                        <nav className="mt-3 flex flex-wrap gap-1">
                            {invoices.links.map((l, idx) =>
                                l.url ? (
                                    <Link
                                        key={idx}
                                        href={l.url}
                                        preserveState
                                        className={`rounded px-2 py-1 text-sm ${l.active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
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
                </Panel>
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
