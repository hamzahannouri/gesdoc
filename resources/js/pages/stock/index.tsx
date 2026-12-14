import { Head, Link, router, useForm } from '@inertiajs/react';
import { Archive, PackageMinus, PackagePlus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { formatDate, formatDateTime, useTimezone } from '@/lib/format';
import { useT } from '@/lib/i18n';

type State = 'ok' | 'low' | 'out' | 'expiring' | 'expired';
type Item = {
    id: number;
    name: string;
    category: string;
    unit: string;
    alert_threshold: number;
    quantity: number;
    active: boolean;
    notes: string | null;
    next_expiry: string | null;
    state: State;
};
type Lot = {
    id: number;
    lot_number: string | null;
    expires_on: string | null;
    received_on: string;
    quantity: number;
    expired: boolean;
};
type Movement = {
    id: number;
    kind: string;
    quantity: number;
    reason: string | null;
    lot: string | null;
    user: string | null;
    created_at: string;
};
type Props = {
    categories: { value: string; label: string }[];
    kinds: Record<string, string>;
    showArchived: boolean;
    alerts: { low: number; out: number; expiring: number; expired: number };
    items: Item[];
    selected: { id: number; lots: Lot[]; movements: Movement[] } | null;
};

const STATES: Record<State, [string, PillTone]> = {
    ok: ['En stock', 'green'],
    low: ['Stock bas', 'amber'],
    out: ['Rupture', 'red'],
    expiring: ['Périme bientôt', 'amber'],
    expired: ['Lot périmé', 'red'],
};

const emptyItem = {
    name: '',
    category: 'consommable',
    unit: 'unité',
    alert_threshold: 0,
    notes: '',
};

export default function Stock({
    categories,
    kinds,
    showArchived,
    alerts,
    items,
    selected,
}: Props) {
    const t = useT();
    const tz = useTimezone();
    const [query, setQuery] = useState('');
    const [creating, setCreating] = useState(false);
    const current = selected
        ? (items.find((i) => i.id === selected.id) ?? null)
        : null;
    const catLabel = (v: string) =>
        t(categories.find((c) => c.value === v)?.label ?? v);
    const shown = items.filter((i) =>
        i.name.toLowerCase().includes(query.trim().toLowerCase()),
    );
    const open = (id: number | null) =>
        router.get(
            '/stock',
            {
                ...(id ? { article: id } : {}),
                ...(showArchived ? { archives: 1 } : {}),
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    return (
        <>
            <Head title={t('Stock')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Stock des consommables et vaccins')}
                    subtitle={t(
                        "Seuil d'alerte et dates de péremption. Les sorties prennent d'abord les lots qui périment le plus tôt.",
                    )}
                    actions={
                        <Button
                            onClick={() => {
                                setCreating(true);
                                open(null);
                            }}
                        >
                            <Plus className="size-4" /> {t('Nouvel article')}
                        </Button>
                    }
                />

                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    {(
                        [
                            ['Sous le seuil', alerts.low, 'amber'],
                            ['En rupture', alerts.out, 'red'],
                            [
                                'Lots qui périment dans 30 jours',
                                alerts.expiring,
                                'amber',
                            ],
                            ['Lots périmés', alerts.expired, 'red'],
                        ] as [string, number, PillTone][]
                    ).map(([label, n, tone]) => (
                        <div
                            key={label}
                            className="rounded-xl border bg-card p-3"
                        >
                            <div
                                className={`text-2xl font-semibold tabular-nums ${n > 0 ? (tone === 'red' ? 'text-red-600' : 'text-amber-600') : ''}`}
                            >
                                {n}
                            </div>
                            <div className="text-xs text-muted-foreground">
                                {t(label)}
                            </div>
                        </div>
                    ))}
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
                    <Panel
                        title={t('Articles')}
                        actions={
                            <div className="flex items-center gap-2">
                                <Input
                                    className="w-48"
                                    placeholder={t('Rechercher')}
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                />
                                <label className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <input
                                        type="checkbox"
                                        checked={showArchived}
                                        onChange={(e) =>
                                            router.get(
                                                '/stock',
                                                e.target.checked
                                                    ? { archives: 1 }
                                                    : {},
                                                {
                                                    preserveState: true,
                                                    replace: true,
                                                },
                                            )
                                        }
                                    />
                                    {t('Archivés')}
                                </label>
                            </div>
                        }
                    >
                        {shown.length === 0 ? (
                            <Empty>
                                {items.length === 0
                                    ? t(
                                          'Aucun article. Ajoutez vos consommables et vaccins pour suivre leur stock.',
                                      )
                                    : t('Aucun article ne correspond.')}
                            </Empty>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="text-left text-xs text-muted-foreground">
                                        <tr>
                                            <th className="py-2 pe-2 font-normal">
                                                {t('Article')}
                                            </th>
                                            <th className="py-2 pe-2 font-normal">
                                                {t('Catégorie')}
                                            </th>
                                            <th className="py-2 pe-2 text-end font-normal">
                                                {t('Quantité')}
                                            </th>
                                            <th className="py-2 pe-2 text-end font-normal">
                                                {t('Seuil')}
                                            </th>
                                            <th className="py-2 pe-2 font-normal">
                                                {t('Péremption la plus proche')}
                                            </th>
                                            <th className="py-2 font-normal">
                                                {t('État')}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {shown.map((i) => (
                                            <tr
                                                key={i.id}
                                                onClick={() => {
                                                    setCreating(false);
                                                    open(i.id);
                                                }}
                                                className={`cursor-pointer hover:bg-accent/50 ${selected?.id === i.id ? 'bg-accent/60' : ''} ${i.active ? '' : 'opacity-50'}`}
                                            >
                                                <td className="py-2 pe-2 font-medium">
                                                    {i.name}
                                                </td>
                                                <td className="py-2 pe-2">
                                                    {catLabel(i.category)}
                                                </td>
                                                <td className="py-2 pe-2 text-end tabular-nums">
                                                    {i.quantity}{' '}
                                                    <span className="text-xs text-muted-foreground">
                                                        {i.unit}
                                                    </span>
                                                </td>
                                                <td className="py-2 pe-2 text-end text-muted-foreground tabular-nums">
                                                    {i.alert_threshold || '—'}
                                                </td>
                                                <td className="py-2 pe-2">
                                                    {i.next_expiry
                                                        ? formatDate(
                                                              i.next_expiry,
                                                              tz,
                                                          )
                                                        : '—'}
                                                </td>
                                                <td className="py-2">
                                                    <Pill
                                                        tone={
                                                            STATES[i.state][1]
                                                        }
                                                    >
                                                        {t(STATES[i.state][0])}
                                                    </Pill>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Panel>

                    <div className="grid content-start gap-4">
                        {creating && !current && (
                            <ItemForm
                                categories={categories}
                                onDone={() => setCreating(false)}
                            />
                        )}
                        {current && selected && (
                            <ItemDetail
                                key={current.id}
                                item={current}
                                lots={selected.lots}
                                movements={selected.movements}
                                categories={categories}
                                kinds={kinds}
                            />
                        )}
                        {!creating && !current && (
                            <Panel title={t('Détail')}>
                                <Empty>
                                    {t(
                                        'Choisissez un article pour voir ses lots, faire une entrée ou une sortie.',
                                    )}
                                </Empty>
                            </Panel>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}

function ItemForm({
    categories,
    item,
    onDone,
}: {
    categories: Props['categories'];
    item?: Item;
    onDone?: () => void;
}) {
    const t = useT();
    const form = useForm(
        item
            ? {
                  name: item.name,
                  category: item.category,
                  unit: item.unit,
                  alert_threshold: item.alert_threshold,
                  notes: item.notes ?? '',
                  active: item.active,
              }
            : { ...emptyItem, active: true },
    );
    const { data, setData, errors } = form;

    return (
        <Panel title={item ? t("Modifier l'article") : t('Nouvel article')}>
            <form
                className="grid gap-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (item) {
                        form.put(`/stock/${item.id}`, {
                            preserveScroll: true,
                            onSuccess: onDone,
                        });
                    } else {
                        form.post('/stock', {
                            preserveScroll: true,
                            onSuccess: onDone,
                        });
                    }
                }}
            >
                <Field label={t('Nom')} error={errors.name} required>
                    <Input
                        value={data.name}
                        onChange={(e) => setData('name', e.target.value)}
                        placeholder={t('Exemple : Gants nitrile taille M')}
                    />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label={t('Catégorie')} error={errors.category}>
                        <NativeSelect
                            value={data.category}
                            onChange={(e) =>
                                setData('category', e.target.value)
                            }
                        >
                            {categories.map((c) => (
                                <option key={c.value} value={c.value}>
                                    {t(c.label)}
                                </option>
                            ))}
                        </NativeSelect>
                    </Field>
                    <Field label={t('Unité')} error={errors.unit}>
                        <Input
                            value={data.unit}
                            onChange={(e) => setData('unit', e.target.value)}
                            placeholder={t('boîte, flacon, dose...')}
                        />
                    </Field>
                </div>
                <Field
                    label={t("Seuil d'alerte")}
                    error={errors.alert_threshold}
                    hint={t(
                        'Une alerte apparaît quand la quantité descend à ce niveau. 0 pour aucune alerte.',
                    )}
                >
                    <Input
                        type="number"
                        min={0}
                        value={data.alert_threshold}
                        onChange={(e) =>
                            setData('alert_threshold', Number(e.target.value))
                        }
                    />
                </Field>
                <Field label={t('Notes')} error={errors.notes}>
                    <Textarea
                        rows={2}
                        value={data.notes}
                        onChange={(e) => setData('notes', e.target.value)}
                        placeholder={t(
                            'Fournisseur, référence, lieu de rangement...',
                        )}
                    />
                </Field>
                {item && (
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={!data.active}
                            onChange={(e) =>
                                setData('active', !e.target.checked)
                            }
                        />{' '}
                        {t('Archiver cet article (il ne sera plus suivi)')}
                    </label>
                )}
                <div className="flex gap-2">
                    <Button
                        type="submit"
                        disabled={form.processing || !data.name}
                    >
                        {item ? t('Enregistrer') : t("Ajouter l'article")}
                    </Button>
                    {onDone && (
                        <Button type="button" variant="ghost" onClick={onDone}>
                            {t('Annuler')}
                        </Button>
                    )}
                </div>
            </form>
        </Panel>
    );
}

function ItemDetail({
    item,
    lots,
    movements,
    categories,
    kinds,
}: {
    item: Item;
    lots: Lot[];
    movements: Movement[];
    categories: Props['categories'];
    kinds: Record<string, string>;
}) {
    const t = useT();
    const tz = useTimezone();
    const [editing, setEditing] = useState(false);
    const receive = useForm({
        quantity: '',
        lot_number: '',
        expires_on: '',
        reason: '',
    });
    const use = useForm({ quantity: '', reason: '' });

    useEffect(() => setEditing(false), [item.id]);

    if (editing) {
        return (
            <ItemForm
                categories={categories}
                item={item}
                onDone={() => setEditing(false)}
            />
        );
    }

    const adjust = (lot: Lot) => {
        const counted = window.prompt(
            t('Quantité comptée pour ce lot :'),
            String(lot.quantity),
        );
        if (
            counted === null ||
            counted.trim() === '' ||
            Number.isNaN(Number(counted))
        ) {
            return;
        }
        const reason = window.prompt(
            t("Raison de l'écart (inventaire, casse...) :"),
            t('Inventaire'),
        );
        if (reason) {
            router.put(
                `/stock/lots/${lot.id}`,
                { quantity: Number(counted), reason },
                { preserveScroll: true },
            );
        }
    };
    const discard = (lot: Lot) => {
        const reason = window.prompt(
            t('Mettre au rebut les :n restant(s) de ce lot. Raison :', {
                n: lot.quantity,
            }),
            lot.expired ? t('Périmé') : '',
        );
        if (reason) {
            router.post(
                `/stock/lots/${lot.id}/rebut`,
                { reason },
                { preserveScroll: true },
            );
        }
    };

    return (
        <>
            <Panel
                title={item.name}
                actions={
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditing(true)}
                    >
                        {t('Modifier')}
                    </Button>
                }
            >
                <div className="mb-3 flex items-baseline gap-2">
                    <span className="text-3xl font-semibold tabular-nums">
                        {item.quantity}
                    </span>
                    <span className="text-sm text-muted-foreground">
                        {item.unit}
                    </span>
                    <Pill tone={STATES[item.state][1]}>
                        {t(STATES[item.state][0])}
                    </Pill>
                </div>
                {item.notes && (
                    <p className="mb-3 text-sm text-muted-foreground">
                        {item.notes}
                    </p>
                )}

                <form
                    className="grid gap-2 rounded-md border p-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        receive.transform((d) => ({
                            ...d,
                            quantity: Number(d.quantity),
                            expires_on: d.expires_on || null,
                            lot_number: d.lot_number || null,
                        }));
                        receive.post(`/stock/${item.id}/entree`, {
                            preserveScroll: true,
                            onSuccess: () => receive.reset(),
                        });
                    }}
                >
                    <div className="flex items-center gap-2 text-sm font-medium">
                        <PackagePlus className="size-4" /> {t('Entrée')}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <Field
                            label={t('Quantité')}
                            error={receive.errors.quantity}
                        >
                            <Input
                                type="number"
                                min={1}
                                value={receive.data.quantity}
                                onChange={(e) =>
                                    receive.setData('quantity', e.target.value)
                                }
                            />
                        </Field>
                        <Field
                            label={t('N° de lot')}
                            error={receive.errors.lot_number}
                        >
                            <Input
                                value={receive.data.lot_number}
                                onChange={(e) =>
                                    receive.setData(
                                        'lot_number',
                                        e.target.value,
                                    )
                                }
                            />
                        </Field>
                        <Field
                            label={t('Péremption')}
                            error={receive.errors.expires_on}
                        >
                            <Input
                                type="date"
                                value={receive.data.expires_on}
                                onChange={(e) =>
                                    receive.setData(
                                        'expires_on',
                                        e.target.value,
                                    )
                                }
                            />
                        </Field>
                    </div>
                    <div className="flex gap-2">
                        <Input
                            placeholder={t(
                                'Fournisseur ou remarque (facultatif)',
                            )}
                            value={receive.data.reason}
                            onChange={(e) =>
                                receive.setData('reason', e.target.value)
                            }
                        />
                        <Button
                            type="submit"
                            disabled={
                                receive.processing || !receive.data.quantity
                            }
                        >
                            {t('Ajouter')}
                        </Button>
                    </div>
                </form>

                <form
                    className="mt-3 grid gap-2 rounded-md border p-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        use.transform((d) => ({
                            ...d,
                            quantity: Number(d.quantity),
                        }));
                        use.post(`/stock/${item.id}/sortie`, {
                            preserveScroll: true,
                            onSuccess: () => use.reset(),
                        });
                    }}
                >
                    <div className="flex items-center gap-2 text-sm font-medium">
                        <PackageMinus className="size-4" /> {t('Sortie')}
                    </div>
                    <div className="grid grid-cols-[100px_1fr_auto] items-start gap-2">
                        <Input
                            type="number"
                            min={1}
                            placeholder={t('Qté')}
                            value={use.data.quantity}
                            onChange={(e) =>
                                use.setData('quantity', e.target.value)
                            }
                        />
                        <Input
                            placeholder={t('Motif (facultatif)')}
                            value={use.data.reason}
                            onChange={(e) =>
                                use.setData('reason', e.target.value)
                            }
                        />
                        <Button
                            type="submit"
                            variant="outline"
                            disabled={use.processing || !use.data.quantity}
                        >
                            {t('Retirer')}
                        </Button>
                    </div>
                    {use.errors.quantity && (
                        <p className="text-xs text-red-600">
                            {use.errors.quantity}
                        </p>
                    )}
                </form>
            </Panel>

            <Panel title={t('Lots en stock')}>
                {lots.length === 0 ? (
                    <Empty>{t('Aucun lot en stock.')}</Empty>
                ) : (
                    <ul className="divide-y text-sm">
                        {lots.map((l) => (
                            <li
                                key={l.id}
                                className="flex items-center gap-2 py-2"
                            >
                                <div className="flex-1">
                                    <div className="font-medium">
                                        {l.lot_number
                                            ? t('Lot :n', { n: l.lot_number })
                                            : t('Sans numéro de lot')}
                                    </div>
                                    <div
                                        className={`text-xs ${l.expired ? 'font-medium text-red-600' : 'text-muted-foreground'}`}
                                    >
                                        {l.expires_on
                                            ? t('Périme le :d', {
                                                  d: formatDate(
                                                      l.expires_on,
                                                      tz,
                                                  ),
                                              })
                                            : t('Sans date de péremption')}{' '}
                                        ·{' '}
                                        {t('reçu le :d', {
                                            d: formatDate(l.received_on, tz),
                                        })}
                                    </div>
                                </div>
                                <span className="tabular-nums">
                                    {l.quantity}
                                </span>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => adjust(l)}
                                >
                                    {t('Corriger')}
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    title={t('Mettre au rebut')}
                                    onClick={() => discard(l)}
                                >
                                    <Archive className="size-4" />
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>

            <Panel title={t('Mouvements')}>
                {movements.length === 0 ? (
                    <Empty>{t('Aucun mouvement.')}</Empty>
                ) : (
                    <ul className="divide-y text-sm">
                        {movements.map((m) => (
                            <li
                                key={m.id}
                                className="flex items-start justify-between gap-2 py-1.5"
                            >
                                <div>
                                    <div>
                                        {t(kinds[m.kind] ?? m.kind)}
                                        {m.lot
                                            ? ` · ${t('Lot :n', { n: m.lot })}`
                                            : ''}
                                        {m.reason ? ` · ${m.reason}` : ''}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        {formatDateTime(m.created_at, tz)}
                                        {m.user ? ` · ${m.user}` : ''}
                                    </div>
                                </div>
                                <span
                                    className={`tabular-nums ${m.quantity < 0 ? 'text-muted-foreground' : 'text-emerald-700'}`}
                                >
                                    {m.quantity > 0
                                        ? `+${m.quantity}`
                                        : m.quantity}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
                <Link
                    href="/depenses"
                    className="mt-2 inline-block text-xs text-muted-foreground underline"
                >
                    {t("Saisir l'achat dans les dépenses")}
                </Link>
            </Panel>
        </>
    );
}
