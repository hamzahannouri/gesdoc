import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import {
    Field,
    NativeSelect,
    PageHeader,
    Panel,
    Textarea,
} from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useT } from '@/lib/i18n';

type Organism = {
    id: number;
    code: string;
    name: string;
    name_ar: string | null;
    kind: string;
    form_name: string | null;
    default_rate: number | null;
    active: boolean;
    notes: string | null;
};

const KIND: Record<string, string> = {
    amo: 'AMO',
    mutuelle: 'Mutuelle',
    assurance: 'Assurance',
};

export default function Organisms({
    organisms,
    kinds,
}: {
    organisms: Organism[];
    kinds: string[];
}) {
    const t = useT();
    const empty = {
        id: null as number | null,
        code: '',
        name: '',
        name_ar: '',
        kind: 'mutuelle',
        form_name: '',
        default_rate: '',
        active: true,
        notes: '',
    };
    const [form, setForm] = useState(empty);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const save = () =>
        router.post(
            '/plateforme/organismes',
            {
                ...form,
                default_rate:
                    form.default_rate === '' ? null : Number(form.default_rate),
                name_ar: form.name_ar || null,
                form_name: form.form_name || null,
                notes: form.notes || null,
            } as never,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setForm(empty);
                    setErrors({});
                },
                onError: (e) => setErrors(e as Record<string, string>),
            },
        );

    return (
        <>
            <Head title={t('Organismes')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Organismes (console GesDoc)')}
                    subtitle={t(
                        'Liste commune à tous les cabinets : AMO, mutuelles et assurances.',
                    )}
                />
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
                    <Panel>
                        <table className="w-full text-sm">
                            <thead className="text-xs text-muted-foreground">
                                <tr className="border-b">
                                    <th className="py-2 text-start font-medium">
                                        {t('Code')}
                                    </th>
                                    <th className="py-2 text-start font-medium">
                                        {t('Nom')}
                                    </th>
                                    <th className="py-2 text-start font-medium">
                                        {t('Type')}
                                    </th>
                                    <th className="py-2 text-end font-medium">
                                        {t('Part usuelle')}
                                    </th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                {organisms.map((o) => (
                                    <tr
                                        key={o.id}
                                        className={`border-b last:border-0 ${o.active ? '' : 'opacity-50'}`}
                                    >
                                        <td className="py-1.5">{o.code}</td>
                                        <td className="py-1.5">
                                            {o.name}
                                            {o.notes && (
                                                <div className="text-xs text-muted-foreground">
                                                    {o.notes}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-1.5">
                                            {t(KIND[o.kind] ?? o.kind)}
                                        </td>
                                        <td className="py-1.5 text-end">
                                            {o.default_rate !== null
                                                ? `${o.default_rate} %`
                                                : '—'}
                                        </td>
                                        <td className="py-1.5 text-end">
                                            <button
                                                type="button"
                                                className="text-primary underline"
                                                onClick={() =>
                                                    setForm({
                                                        id: o.id,
                                                        code: o.code,
                                                        name: o.name,
                                                        name_ar:
                                                            o.name_ar ?? '',
                                                        kind: o.kind,
                                                        form_name:
                                                            o.form_name ?? '',
                                                        default_rate:
                                                            o.default_rate !==
                                                            null
                                                                ? String(
                                                                      o.default_rate,
                                                                  )
                                                                : '',
                                                        active: o.active,
                                                        notes: o.notes ?? '',
                                                    })
                                                }
                                            >
                                                {t('Modifier')}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </Panel>
                    <Panel
                        title={
                            form.id
                                ? t('Modifier l’organisme')
                                : t('Nouvel organisme')
                        }
                    >
                        <div className="grid gap-3">
                            <div className="grid grid-cols-2 gap-3">
                                <Field
                                    label={t('Code')}
                                    error={errors.code}
                                    required
                                >
                                    <Input
                                        value={form.code}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                code: e.target.value.toUpperCase(),
                                            })
                                        }
                                    />
                                </Field>
                                <Field label={t('Type')}>
                                    <NativeSelect
                                        value={form.kind}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                kind: e.target.value,
                                            })
                                        }
                                    >
                                        {kinds.map((k) => (
                                            <option key={k} value={k}>
                                                {t(KIND[k] ?? k)}
                                            </option>
                                        ))}
                                    </NativeSelect>
                                </Field>
                            </div>
                            <Field
                                label={t('Nom')}
                                error={errors.name}
                                required
                            >
                                <Input
                                    value={form.name}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            name: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                            <Field label={t('Nom en arabe')}>
                                <Input
                                    dir="rtl"
                                    value={form.name_ar}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            name_ar: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                            <div className="grid grid-cols-2 gap-3">
                                <Field label={t('Formulaire')}>
                                    <Input
                                        value={form.form_name}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                form_name: e.target.value,
                                            })
                                        }
                                    />
                                </Field>
                                <Field
                                    label={t('Part usuelle (%)')}
                                    error={errors.default_rate}
                                >
                                    <Input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={form.default_rate}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                default_rate: e.target.value,
                                            })
                                        }
                                    />
                                </Field>
                            </div>
                            <Field label={t('Notes')}>
                                <Textarea
                                    rows={2}
                                    value={form.notes}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            notes: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={form.active}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            active: e.target.checked,
                                        })
                                    }
                                />{' '}
                                {t('Actif')}
                            </label>
                            <div className="flex gap-2">
                                <Button
                                    onClick={save}
                                    disabled={!form.code || !form.name}
                                >
                                    {t('Enregistrer')}
                                </Button>
                                {form.id && (
                                    <Button
                                        variant="outline"
                                        onClick={() => setForm(empty)}
                                    >
                                        {t('Annuler')}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </Panel>
                </div>
            </div>
        </>
    );
}

Organisms.layout = {
    breadcrumbs: [{ title: 'Organismes', href: '/plateforme/organismes' }],
};
