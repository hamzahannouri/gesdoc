import { Head, Link, router } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Empty, PageHeader, Panel } from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import { COVERAGE_LABELS, useT } from '@/lib/i18n';
import type { Paginated, PatientSummary } from '@/types/gesdoc';

type Props = {
    patients: Paginated<PatientSummary>;
    filters: { q: string; archived: boolean };
};

export default function PatientsIndex({ patients, filters }: Props) {
    const t = useT();
    const can = useCan();
    const [q, setQ] = useState(filters.q ?? '');
    const first = useRef(true);

    useEffect(() => {
        if (first.current) {
            first.current = false;

            return;
        }
        const id = window.setTimeout(() => {
            router.get(
                '/patients',
                {
                    q: q || undefined,
                    archived: filters.archived ? 1 : undefined,
                },
                {
                    preserveState: true,
                    replace: true,
                    only: ['patients', 'filters'],
                },
            );
        }, 300);

        return () => window.clearTimeout(id);
    }, [q, filters.archived]);

    return (
        <>
            <Head title={t('Patients')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Patients')}
                    subtitle={t(':n dossier(s)', { n: patients.total })}
                    actions={
                        can('patients.write') && (
                            <Button asChild>
                                <Link href="/patients-nouveau">
                                    <Plus className="size-4" />{' '}
                                    {t('Nouveau patient')}
                                </Link>
                            </Button>
                        )
                    }
                />
                <div className="flex flex-wrap items-center gap-3">
                    <div className="relative w-full max-w-md">
                        <Search className="pointer-events-none absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
                        <Input
                            autoFocus
                            className="ps-8"
                            placeholder={t(
                                'Nom, téléphone, CIN ou n° de dossier',
                            )}
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                        />
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={filters.archived}
                            onChange={(e) =>
                                router.get(
                                    '/patients',
                                    {
                                        q: q || undefined,
                                        archived: e.target.checked
                                            ? 1
                                            : undefined,
                                    },
                                    { preserveState: true, replace: true },
                                )
                            }
                        />
                        {t('Inclure les archivés')}
                    </label>
                </div>
                <Panel>
                    {patients.data.length === 0 ? (
                        <Empty>{t('Aucun patient trouvé.')}</Empty>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="text-start text-xs text-muted-foreground">
                                    <tr className="border-b">
                                        <th className="py-2 text-start font-medium">
                                            {t('Dossier')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Nom')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Âge')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Téléphone')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('CIN')}
                                        </th>
                                        <th className="py-2 text-start font-medium">
                                            {t('Couverture')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {patients.data.map((p) => (
                                        <tr
                                            key={p.id}
                                            className={`border-b last:border-0 hover:bg-muted/50 ${p.archived ? 'opacity-50' : ''}`}
                                        >
                                            <td className="py-2 text-muted-foreground tabular-nums">
                                                {p.file_number}
                                            </td>
                                            <td className="py-2">
                                                <Link
                                                    href={`/patients/${p.id}`}
                                                    className="font-medium hover:underline"
                                                >
                                                    {p.full_name}
                                                </Link>
                                                {p.full_name_ar && (
                                                    <span
                                                        className="ms-2 text-muted-foreground"
                                                        dir="rtl"
                                                    >
                                                        {p.full_name_ar}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2">
                                                {p.age ?? '—'}
                                            </td>
                                            <td
                                                className="py-2 tabular-nums"
                                                dir="ltr"
                                            >
                                                {p.phone ?? '—'}
                                            </td>
                                            <td className="py-2">
                                                {p.cin ?? '—'}
                                            </td>
                                            <td className="py-2">
                                                {t(
                                                    COVERAGE_LABELS[
                                                        p.coverage_type
                                                    ] ?? p.coverage_type,
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {patients.last_page > 1 && (
                        <nav className="mt-3 flex flex-wrap gap-1">
                            {patients.links.map((l, i) =>
                                l.url ? (
                                    <Link
                                        key={i}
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
                                ) : (
                                    <span
                                        key={i}
                                        className="px-2 py-1 text-sm text-muted-foreground"
                                        dangerouslySetInnerHTML={{
                                            __html: l.label,
                                        }}
                                    />
                                ),
                            )}
                        </nav>
                    )}
                </Panel>
            </div>
        </>
    );
}

PatientsIndex.layout = {
    breadcrumbs: [{ title: 'Patients', href: '/patients' }],
};
