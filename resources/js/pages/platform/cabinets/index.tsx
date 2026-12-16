import { Head, Link, router } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import {
    Empty,
    NativeSelect,
    PageHeader,
    Panel,
} from '@/components/gesdoc/fields';
import { StatePill } from '@/components/gesdoc/state-pill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useT } from '@/lib/i18n';
import { bytes, CYCLE_LABELS, day, STATE_LABELS } from '@/lib/platform';

type Row = {
    id: number;
    name: string;
    city: string | null;
    metier: string;
    plan: string | null;
    billing_cycle: string | null;
    state: string;
    period_end: string | null;
    active_users: number;
    max_users: number | null;
    bytes: number | null;
    patients_count: number | null;
};

export default function PlatformCabinets({
    cabinets,
    filters,
}: {
    cabinets: Row[];
    filters: { q: string | null; etat: string | null };
}) {
    const t = useT();
    const [q, setQ] = useState(filters.q ?? '');
    const go = (params: Record<string, string>) =>
        router.get(
            '/plateforme/cabinets',
            { q, etat: filters.etat ?? '', ...params },
            { preserveState: true, replace: true },
        );

    return (
        <>
            <Head title={t('Cabinets')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Cabinets')}
                    subtitle={t(':n cabinet(s)', { n: cabinets.length })}
                    actions={
                        <Button asChild>
                            <Link href="/plateforme/cabinets/nouveau">
                                <Plus className="size-4" />{' '}
                                {t('Nouveau cabinet')}
                            </Link>
                        </Button>
                    }
                />
                <Panel>
                    <form
                        className="mb-3 flex flex-wrap gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            go({});
                        }}
                    >
                        <Input
                            className="w-64"
                            placeholder={t('Nom ou ville')}
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                        />
                        <NativeSelect
                            className="w-48"
                            value={filters.etat ?? ''}
                            onChange={(e) => go({ etat: e.target.value })}
                        >
                            <option value="">{t('Tous les états')}</option>
                            {Object.entries(STATE_LABELS).map(([k, v]) => (
                                <option key={k} value={k}>
                                    {t(v)}
                                </option>
                            ))}
                        </NativeSelect>
                        <Button type="submit" variant="outline">
                            {t('Rechercher')}
                        </Button>
                    </form>
                    {cabinets.length === 0 ? (
                        <Empty>{t('Aucun cabinet.')}</Empty>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="text-xs text-muted-foreground">
                                    <tr className="border-b">
                                        <th className="py-2 text-start font-medium">
                                            {t('Cabinet')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Métier')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Abonnement')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('État')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Fin de période')}
                                        </th>
                                        <th className="py-2 text-end font-medium">
                                            {t('Comptes')}
                                        </th>
                                        <th className="py-2 text-end font-medium">
                                            {t('Patients')}
                                        </th>
                                        <th className="py-2 text-end font-medium">
                                            {t('Données')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {cabinets.map((c) => (
                                        <tr
                                            key={c.id}
                                            className="border-b last:border-0"
                                        >
                                            <td className="py-2">
                                                <Link
                                                    href={`/plateforme/cabinets/${c.id}`}
                                                    className="font-medium hover:underline"
                                                >
                                                    {c.name}
                                                </Link>
                                                <div className="text-xs text-muted-foreground">
                                                    {c.city}
                                                </div>
                                            </td>
                                            <td className="py-2">
                                                {t(c.metier)}
                                            </td>
                                            <td className="py-2">
                                                {c.plan ?? '—'}{' '}
                                                {c.billing_cycle && (
                                                    <span className="text-muted-foreground">
                                                        ·{' '}
                                                        {t(
                                                            CYCLE_LABELS[
                                                                c.billing_cycle
                                                            ],
                                                        )}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2">
                                                <StatePill state={c.state} />
                                            </td>
                                            <td className="py-2">
                                                {day(c.period_end)}
                                            </td>
                                            <td
                                                className="py-2 text-end"
                                                dir="ltr"
                                            >
                                                {c.active_users} /{' '}
                                                {c.max_users ?? '∞'}
                                            </td>
                                            <td className="py-2 text-end">
                                                {c.patients_count ?? '—'}
                                            </td>
                                            <td
                                                className="py-2 text-end"
                                                dir="ltr"
                                            >
                                                {bytes(c.bytes)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Panel>
            </div>
        </>
    );
}
