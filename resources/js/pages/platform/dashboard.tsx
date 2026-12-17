import { Head, Link } from '@inertiajs/react';
import {
    Building2,
    Database,
    HardDrive,
    Plus,
    Users,
    Wallet,
} from 'lucide-react';
import { Empty, PageHeader, Panel } from '@/components/gesdoc/fields';
import { StatePill } from '@/components/gesdoc/state-pill';
import { Button } from '@/components/ui/button';
import { formatDateTime, money } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { bytes, day, STATE_LABELS } from '@/lib/platform';

type Props = {
    stats: {
        cabinets: number;
        states: Record<string, number>;
        mrr_cents: number;
        active_users: number;
        db_bytes: number;
        file_bytes: number;
        measured_at: string | null;
    };
    attention: {
        cabinet_id: number;
        cabinet: string;
        city: string | null;
        plan: string;
        state: string;
        period_end: string;
    }[];
    byPlan: { name: string; count: number }[];
    biggest: { cabinet_id: number; cabinet: string; bytes: number }[];
};

export default function PlatformDashboard({
    stats,
    attention,
    byPlan,
    biggest,
}: Props) {
    const t = useT();

    const tiles = [
        {
            label: t('Cabinets'),
            value: String(stats.cabinets),
            icon: Building2,
        },
        {
            label: t('Revenu mensuel (abonnements payés)'),
            value: money(stats.mrr_cents),
            icon: Wallet,
        },
        {
            label: t('Comptes actifs'),
            value: String(stats.active_users),
            icon: Users,
        },
        {
            label: t('Base de données'),
            value: bytes(stats.db_bytes),
            icon: Database,
        },
        {
            label: t('Fichiers'),
            value: bytes(stats.file_bytes),
            icon: HardDrive,
        },
    ];

    return (
        <>
            <Head title={t('Plateforme')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Plateforme GesDoc')}
                    subtitle={t(
                        'Cabinets, abonnements et volume des données. Les données des patients ne sont pas visibles ici.',
                    )}
                    actions={
                        <Button asChild>
                            <Link href="/plateforme/cabinets/nouveau">
                                <Plus className="size-4" />{' '}
                                {t('Nouveau cabinet')}
                            </Link>
                        </Button>
                    }
                />

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                    {tiles.map((tile) => (
                        <div
                            key={tile.label}
                            className="min-w-0 rounded-xl border bg-card p-4 shadow-xs max-sm:last:col-span-2"
                        >
                            <tile.icon className="mb-2 size-5 text-primary" />
                            <div
                                className="text-lg font-semibold break-words tabular-nums sm:text-xl"
                                dir="ltr"
                            >
                                {tile.value}
                            </div>
                            <div className="text-xs text-muted-foreground">
                                {tile.label}
                            </div>
                        </div>
                    ))}
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Panel title={t('Abonnements par état')}>
                        <ul className="grid gap-2 text-sm">
                            {Object.keys(STATE_LABELS)
                                .filter((s) => s !== 'none')
                                .map((s) => (
                                    <li
                                        key={s}
                                        className="flex items-center justify-between"
                                    >
                                        <Link
                                            href={`/plateforme/cabinets?etat=${s}`}
                                            className="hover:underline"
                                        >
                                            <StatePill state={s} />
                                        </Link>
                                        <span className="font-medium">
                                            {stats.states[s] ?? 0}
                                        </span>
                                    </li>
                                ))}
                        </ul>
                    </Panel>
                    <Panel title={t('Cabinets par plan')}>
                        <ul className="grid gap-2 text-sm">
                            {byPlan.map((p) => (
                                <li
                                    key={p.name}
                                    className="flex justify-between"
                                >
                                    <span>{p.name}</span>
                                    <span className="font-medium">
                                        {p.count}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Panel>
                    <Panel title={t('Plus gros volumes de données')}>
                        {biggest.length === 0 ? (
                            <Empty>{t('Pas encore de mesure.')}</Empty>
                        ) : (
                            <ul className="grid gap-2 text-sm">
                                {biggest.map((b) => (
                                    <li
                                        key={b.cabinet_id}
                                        className="flex justify-between"
                                    >
                                        <Link
                                            href={`/plateforme/cabinets/${b.cabinet_id}`}
                                            className="truncate hover:underline"
                                        >
                                            {b.cabinet}
                                        </Link>
                                        <span className="font-medium" dir="ltr">
                                            {bytes(b.bytes)}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {stats.measured_at && (
                            <p className="mt-3 text-xs text-muted-foreground">
                                {t('Dernière mesure : :d', {
                                    d: formatDateTime(
                                        stats.measured_at,
                                        'Africa/Casablanca',
                                    ),
                                })}
                            </p>
                        )}
                    </Panel>
                </div>

                <Panel
                    title={t(
                        'À suivre : impayés, suspendus et échéances dans les 14 jours',
                    )}
                >
                    {attention.length === 0 ? (
                        <Empty>{t('Rien à signaler.')}</Empty>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="text-xs text-muted-foreground">
                                <tr className="border-b">
                                    <th className="py-2 text-start font-medium">
                                        {t('Cabinet')}
                                    </th>
                                    <th className="py-2 text-start font-medium">
                                        {t('Plan')}
                                    </th>
                                    <th className="py-2 text-start font-medium">
                                        {t('État')}
                                    </th>
                                    <th className="py-2 text-start font-medium">
                                        {t('Fin de période')}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {attention.map((a) => (
                                    <tr
                                        key={a.cabinet_id}
                                        className="border-b last:border-0"
                                    >
                                        <td className="py-2">
                                            <Link
                                                href={`/plateforme/cabinets/${a.cabinet_id}`}
                                                className="font-medium hover:underline"
                                            >
                                                {a.cabinet}
                                            </Link>{' '}
                                            <span className="text-muted-foreground">
                                                {a.city}
                                            </span>
                                        </td>
                                        <td className="py-2">{a.plan}</td>
                                        <td className="py-2">
                                            <StatePill state={a.state} />
                                        </td>
                                        <td className="py-2">
                                            {day(a.period_end)}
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
