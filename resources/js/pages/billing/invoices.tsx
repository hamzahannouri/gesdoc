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
    filters: { status?: string; q?: string };
};

export default function Invoices({ invoices, filters }: Props) {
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
                </div>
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
