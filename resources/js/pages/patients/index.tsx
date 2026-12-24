import { Head, Link, router } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Empty, PageHeader } from '@/components/gesdoc/fields';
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
            <div className="flex flex-col gap-3 p-4 md:p-5">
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
                <div className="min-w-0 overflow-hidden rounded-lg border bg-card shadow-xs">
                    {patients.data.length === 0 ? (
                        <div className="p-4">
                            <Empty>{t('Aucun patient trouvé.')}</Empty>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="gd-table">
                                <thead>
                                    <tr>
                                        <th className="hidden sm:table-cell">
                                            {t('Dossier')}
                                        </th>
                                        <th>{t('Nom')}</th>
                                        <th>{t('Âge')}</th>
                                        <th>{t('Téléphone')}</th>
                                        <th className="hidden md:table-cell">
                                            {t('CIN')}
                                        </th>
                                        <th className="hidden md:table-cell">
                                            {t('Couverture')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {patients.data.map((p) => (
                                        <tr
                                            key={p.id}
                                            className={
                                                p.archived ? 'opacity-50' : ''
                                            }
                                        >
                                            <td className="hidden text-muted-foreground tabular-nums sm:table-cell">
                                                {p.file_number}
                                            </td>
                                            <td>
                                                <Link
                                                    href={`/patients/${p.id}`}
                                                    className="font-semibold hover:text-primary hover:underline"
                                                >
                                                    {p.full_name}
                                                </Link>
                                                {p.full_name_ar && (
                                                    <span className="ms-2 inline-block text-muted-foreground">
                                                        <bdi>
                                                            {p.full_name_ar}
                                                        </bdi>
                                                    </span>
                                                )}
                                                {/* Columns hidden on a phone stay readable here. */}
                                                <span className="block text-xs text-muted-foreground md:hidden">
                                                    <span className="sm:hidden">
                                                        {p.file_number} ·{' '}
                                                    </span>
                                                    {p.cin ? `${p.cin} · ` : ''}
                                                    {t(
                                                        COVERAGE_LABELS[
                                                            p.coverage_type
                                                        ] ?? p.coverage_type,
                                                    )}
                                                </span>
                                            </td>
                                            <td className="tabular-nums">
                                                {p.age ?? '—'}
                                            </td>
                                            <td className="whitespace-nowrap tabular-nums">
                                                <bdi dir="ltr">
                                                    {p.phone ?? '—'}
                                                </bdi>
                                            </td>
                                            <td className="hidden md:table-cell">
                                                {p.cin ?? '—'}
                                            </td>
                                            <td className="hidden md:table-cell">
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
                        <nav className="flex flex-wrap gap-1 border-t p-3">
                            {patients.links.map((l, i) =>
                                l.url ? (
                                    <Link
                                        key={i}
                                        href={l.url}
                                        preserveState
                                        aria-current={
                                            l.active ? 'page' : undefined
                                        }
                                        className={`min-w-8 rounded-md px-2 py-1 text-center text-sm ${l.active ? 'bg-primary font-semibold text-primary-foreground' : 'hover:bg-muted'}`}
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
                </div>
            </div>
        </>
    );
}

PatientsIndex.layout = {
    breadcrumbs: [{ title: 'Patients', href: '/patients' }],
};
