import { Head, router, useForm } from '@inertiajs/react';
import { Download, Trash2 } from 'lucide-react';
import {
    Empty,
    Field,
    NativeSelect,
    PageHeader,
    Panel,
} from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDate, money, toCents, useTimezone } from '@/lib/format';
import { METHOD_LABELS, useT } from '@/lib/i18n';

type Expense = {
    id: number;
    spent_on: string;
    category: string;
    label: string;
    amount_cents: number;
};
type Props = {
    month: string;
    categories: { value: string; label: string }[];
    expenses: Expense[];
    summary: {
        receipts_cents: number;
        receipts_by_method: Record<string, number>;
        expenses_cents: number;
        expenses_by_category: Record<string, number>;
        net_cents: number;
    };
};

export default function Expenses({
    month,
    categories,
    expenses,
    summary,
}: Props) {
    const t = useT();
    const tz = useTimezone();
    const catLabel = (v: string) =>
        t(categories.find((c) => c.value === v)?.label ?? v);
    const today = new Date().toISOString().slice(0, 10);
    const form = useForm({
        spent_on: today,
        category: 'fournitures',
        label: '',
        amount: '',
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.transform((d) => ({
            spent_on: d.spent_on,
            category: d.category,
            label: d.label,
            amount_cents: toCents(d.amount),
        }));
        form.post('/depenses', {
            preserveScroll: true,
            onSuccess: () => form.reset('label', 'amount'),
        });
    };
    const remove = (x: Expense) => {
        if (
            window.confirm(t('Supprimer la dépense « :l » ?', { l: x.label }))
        ) {
            router.delete(`/depenses/${x.id}`, { preserveScroll: true });
        }
    };

    return (
        <>
            <Head title={t('Dépenses')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Dépenses et résultat du mois')}
                    actions={
                        <div className="flex items-center gap-2">
                            <Input
                                type="month"
                                className="w-44"
                                value={month}
                                onChange={(e) =>
                                    e.target.value &&
                                    router.get(
                                        '/depenses',
                                        { mois: e.target.value },
                                        { preserveState: true, replace: true },
                                    )
                                }
                            />
                            <Button variant="outline" asChild>
                                <a href={`/depenses/export?mois=${month}`}>
                                    <Download className="size-4" />{' '}
                                    {t('Export pour le comptable')}
                                </a>
                            </Button>
                        </div>
                    }
                />

                <div className="grid gap-4 sm:grid-cols-3">
                    <Panel title={t('Recettes encaissées')}>
                        <div className="text-2xl font-semibold" dir="ltr">
                            {money(summary.receipts_cents)}
                        </div>
                        <ul className="mt-2 text-xs text-muted-foreground">
                            {Object.entries(summary.receipts_by_method).map(
                                ([m, c]) => (
                                    <li
                                        key={m}
                                        className="flex justify-between"
                                    >
                                        <span>{t(METHOD_LABELS[m] ?? m)}</span>
                                        <span dir="ltr">{money(c)}</span>
                                    </li>
                                ),
                            )}
                        </ul>
                    </Panel>
                    <Panel title={t('Dépenses')}>
                        <div className="text-2xl font-semibold" dir="ltr">
                            {money(summary.expenses_cents)}
                        </div>
                        <ul className="mt-2 text-xs text-muted-foreground">
                            {Object.entries(summary.expenses_by_category).map(
                                ([c, v]) => (
                                    <li
                                        key={c}
                                        className="flex justify-between"
                                    >
                                        <span>{catLabel(c)}</span>
                                        <span dir="ltr">{money(v)}</span>
                                    </li>
                                ),
                            )}
                        </ul>
                    </Panel>
                    <Panel title={t('Résultat du mois')}>
                        <div
                            className={`text-2xl font-semibold ${summary.net_cents < 0 ? 'text-destructive' : 'text-emerald-700 dark:text-emerald-400'}`}
                            dir="ltr"
                        >
                            {money(summary.net_cents)}
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                            {t(
                                'Recettes encaissées moins dépenses saisies, avant impôts.',
                            )}
                        </p>
                    </Panel>
                </div>

                <Panel title={t('Ajouter une dépense')}>
                    <form
                        onSubmit={submit}
                        className="grid gap-3 sm:grid-cols-[10rem_14rem_1fr_9rem_auto] sm:items-end"
                    >
                        <Field
                            label={t('Date')}
                            error={form.errors.spent_on}
                            required
                        >
                            <Input
                                type="date"
                                value={form.data.spent_on}
                                onChange={(e) =>
                                    form.setData('spent_on', e.target.value)
                                }
                            />
                        </Field>
                        <Field
                            label={t('Catégorie')}
                            error={form.errors.category}
                            required
                        >
                            <NativeSelect
                                value={form.data.category}
                                onChange={(e) =>
                                    form.setData('category', e.target.value)
                                }
                            >
                                {categories.map((c) => (
                                    <option key={c.value} value={c.value}>
                                        {t(c.label)}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        <Field
                            label={t('Libellé')}
                            error={form.errors.label}
                            required
                        >
                            <Input
                                value={form.data.label}
                                onChange={(e) =>
                                    form.setData('label', e.target.value)
                                }
                                placeholder={t('Ex. loyer de décembre')}
                            />
                        </Field>
                        <Field
                            label={t('Montant (MAD)')}
                            error={
                                (
                                    form.errors as Record<
                                        string,
                                        string | undefined
                                    >
                                ).amount_cents
                            }
                            required
                        >
                            <Input
                                inputMode="decimal"
                                dir="ltr"
                                value={form.data.amount}
                                onChange={(e) =>
                                    form.setData('amount', e.target.value)
                                }
                            />
                        </Field>
                        <Button type="submit" disabled={form.processing}>
                            {t('Ajouter')}
                        </Button>
                    </form>
                </Panel>

                <Panel title={t('Dépenses du mois')}>
                    {expenses.length === 0 ? (
                        <Empty>{t('Aucune dépense ce mois-ci.')}</Empty>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="text-xs text-muted-foreground">
                                <tr className="border-b">
                                    <th className="py-2 text-start font-medium">
                                        {t('Date')}
                                    </th>
                                    <th className="py-2 text-start font-medium">
                                        {t('Catégorie')}
                                    </th>
                                    <th className="py-2 text-start font-medium">
                                        {t('Libellé')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Montant')}
                                    </th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                {expenses.map((x) => (
                                    <tr
                                        key={x.id}
                                        className="border-b last:border-0"
                                    >
                                        <td className="py-2">
                                            {formatDate(
                                                `${x.spent_on}T12:00:00Z`,
                                                tz,
                                            )}
                                        </td>
                                        <td className="py-2">
                                            {catLabel(x.category)}
                                        </td>
                                        <td className="py-2">{x.label}</td>
                                        <td className="py-2 text-end" dir="ltr">
                                            {money(x.amount_cents)}
                                        </td>
                                        <td className="py-2 text-end">
                                            <Button
                                                size="icon"
                                                variant="ghost"
                                                onClick={() => remove(x)}
                                                aria-label={t('Supprimer')}
                                            >
                                                <Trash2 className="size-4" />
                                            </Button>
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

Expenses.layout = { breadcrumbs: [{ title: 'Dépenses', href: '/depenses' }] };
