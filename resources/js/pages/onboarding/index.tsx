import { Head, router, useForm } from '@inertiajs/react';
import { Check, FileSpreadsheet, Upload } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
    Field,
    NativeSelect,
    PageHeader,
    Panel,
} from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toCents } from '@/lib/format';
import { HttpError, postForm, postJson } from '@/lib/http';
import { useT } from '@/lib/i18n';

type Slot = { weekday: number; starts_at: string; ends_at: string };
type Act = {
    id: number;
    code: string;
    label: string;
    kind: string;
    key_letter: string | null;
    coefficient: number | null;
    price_cents: number;
    min_price_cents: number | null;
    max_price_cents: number | null;
    active: boolean;
};
type Props = {
    cabinet: Record<string, string | null>;
    doctor: { id: number; name: string };
    slots: Slot[];
    acts: Act[];
    fields: string[];
    onboarded: boolean;
};

const STEPS = [
    'Identité du cabinet',
    'Horaires',
    'Tarifs',
    'Patients',
] as const;
const DAYS = [
    'Lundi',
    'Mardi',
    'Mercredi',
    'Jeudi',
    'Vendredi',
    'Samedi',
    'Dimanche',
];

/** SP-02: four short steps, each one can be skipped and done later from the settings. */
export default function Onboarding(props: Props) {
    const t = useT();
    const [step, setStep] = useState(0);
    const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));

    return (
        <>
            <Head title={t('Démarrage')} />
            <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-4">
                <PageHeader
                    title={t('Bienvenue sur GesDoc')}
                    subtitle={t(
                        'Quatre étapes pour que le cabinet soit prêt. Tout reste modifiable ensuite dans les paramètres.',
                    )}
                />
                <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {STEPS.map((label, i) => (
                        <li key={label}>
                            <button
                                type="button"
                                onClick={() => setStep(i)}
                                className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-start text-sm ${i === step ? 'border-primary bg-primary/5 font-medium' : 'text-muted-foreground'}`}
                            >
                                <span
                                    className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs ${i < step ? 'bg-primary text-primary-foreground' : 'border'}`}
                                >
                                    {i < step ? (
                                        <Check className="size-3.5" />
                                    ) : (
                                        i + 1
                                    )}
                                </span>
                                {t(label)}
                            </button>
                        </li>
                    ))}
                </ol>
                {step === 0 && (
                    <IdentityStep cabinet={props.cabinet} onDone={next} />
                )}
                {step === 1 && (
                    <HoursStep
                        doctor={props.doctor}
                        slots={props.slots}
                        onDone={next}
                    />
                )}
                {step === 2 && <TariffsStep acts={props.acts} onDone={next} />}
                {step === 3 && <ImportStep fields={props.fields} />}
                <div className="flex justify-between">
                    <Button
                        variant="ghost"
                        disabled={step === 0}
                        onClick={() => setStep((s) => s - 1)}
                    >
                        {t('Précédent')}
                    </Button>
                    {step < STEPS.length - 1 ? (
                        <Button variant="outline" onClick={next}>
                            {t('Passer cette étape')}
                        </Button>
                    ) : (
                        <Button
                            onClick={() => router.post('/demarrage/terminer')}
                        >
                            {t('Terminer et ouvrir GesDoc')}
                        </Button>
                    )}
                </div>
            </div>
        </>
    );
}

function IdentityStep({
    cabinet,
    onDone,
}: {
    cabinet: Props['cabinet'];
    onDone: () => void;
}) {
    const t = useT();
    const form = useForm({
        name: cabinet.name ?? '',
        specialty: cabinet.specialty ?? 'Médecine générale',
        address: cabinet.address ?? '',
        city: cabinet.city ?? '',
        phone: cabinet.phone ?? '',
        email: cabinet.email ?? '',
        inpe: cabinet.inpe ?? '',
        ordre_number: cabinet.ordre_number ?? '',
        ice: cabinet.ice ?? '',
        tax_id: cabinet.tax_id ?? '',
        locale: cabinet.locale ?? 'fr',
    });
    const input = (
        key: keyof typeof form.data,
        label: string,
        required = false,
        hint?: string,
    ) => (
        <Field
            label={t(label)}
            error={form.errors[key]}
            required={required}
            hint={hint ? t(hint) : undefined}
        >
            <Input
                value={form.data[key]}
                onChange={(e) => form.setData(key, e.target.value)}
            />
        </Field>
    );

    return (
        <Panel title={t('Identité du cabinet')}>
            <p className="mb-3 text-sm text-muted-foreground">
                {t(
                    "Ces informations apparaissent sur les ordonnances, les certificats et les notes d'honoraires.",
                )}
            </p>
            <form
                className="grid gap-3 sm:grid-cols-2"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post('/demarrage/identite', {
                        preserveScroll: true,
                        onSuccess: onDone,
                    });
                }}
            >
                {input('name', 'Nom du cabinet', true)}
                {input('specialty', 'Spécialité', true)}
                {input('address', 'Adresse', true)}
                {input('city', 'Ville', true)}
                {input('phone', 'Téléphone', true)}
                {input('email', 'E-mail du cabinet')}
                {input('inpe', 'INPE')}
                {input('ordre_number', "N° d'inscription à l'Ordre")}
                {input(
                    'ice',
                    'ICE',
                    false,
                    "Identifiant commun de l'entreprise, sur les notes d'honoraires",
                )}
                {input('tax_id', 'Identifiant fiscal (IF)')}
                <Field label={t('Langue des documents')}>
                    <NativeSelect
                        value={form.data.locale}
                        onChange={(e) => form.setData('locale', e.target.value)}
                    >
                        <option value="fr">Français</option>
                        <option value="ar">العربية</option>
                    </NativeSelect>
                </Field>
                <div className="flex items-end justify-end sm:col-span-2">
                    <Button type="submit" disabled={form.processing}>
                        {t('Enregistrer et continuer')}
                    </Button>
                </div>
            </form>
        </Panel>
    );
}

type DayHours = {
    open: boolean;
    am: [string, string];
    pm: [string, string] | null;
};

function toDays(slots: Slot[]): DayHours[] {
    return DAYS.map((_, i) => {
        const day = slots.filter((s) => s.weekday === i + 1);
        if (day.length === 0) {
            return {
                open: slots.length === 0 && i < 5,
                am: ['09:00', '12:30'],
                pm: i < 5 ? ['14:30', '18:30'] : null,
            };
        }

        return {
            open: true,
            am: [day[0].starts_at, day[0].ends_at],
            pm: day[1] ? [day[1].starts_at, day[1].ends_at] : null,
        };
    });
}

function HoursStep({
    doctor,
    slots,
    onDone,
}: {
    doctor: Props['doctor'];
    slots: Slot[];
    onDone: () => void;
}) {
    const t = useT();
    const [days, setDays] = useState<DayHours[]>(() => toDays(slots));
    const [saving, setSaving] = useState(false);
    const update = (i: number, patch: Partial<DayHours>) =>
        setDays((d) => d.map((x, j) => (j === i ? { ...x, ...patch } : x)));

    const save = () => {
        const payload: Slot[] = [];
        days.forEach((d, i) => {
            if (!d.open) {
                return;
            }
            payload.push({
                weekday: i + 1,
                starts_at: d.am[0],
                ends_at: d.am[1],
            });
            if (d.pm) {
                payload.push({
                    weekday: i + 1,
                    starts_at: d.pm[0],
                    ends_at: d.pm[1],
                });
            }
        });
        setSaving(true);
        router.put(
            `/parametres/horaires/${doctor.id}`,
            { slots: payload },
            {
                preserveScroll: true,
                onSuccess: onDone,
                onError: (e) =>
                    toast.error(
                        Object.values(e)[0] ?? t('Vérifiez les horaires.'),
                    ),
                onFinish: () => setSaving(false),
            },
        );
    };
    const time = (value: string, onChange: (v: string) => void) => (
        <Input
            type="time"
            className="w-28"
            value={value}
            onChange={(e) => onChange(e.target.value)}
        />
    );

    return (
        <Panel
            title={t('Horaires de consultation de :name', {
                name: doctor.name,
            })}
        >
            <p className="mb-3 text-sm text-muted-foreground">
                {t(
                    "L'agenda propose les créneaux dans ces horaires. Les autres médecins ajoutent les leurs dans les paramètres.",
                )}
            </p>
            <div className="grid gap-2">
                {days.map((d, i) => (
                    <div
                        key={DAYS[i]}
                        className="flex flex-wrap items-center gap-2 text-sm"
                    >
                        <label className="flex w-28 items-center gap-2">
                            <input
                                type="checkbox"
                                checked={d.open}
                                onChange={(e) =>
                                    update(i, { open: e.target.checked })
                                }
                            />
                            {t(DAYS[i])}
                        </label>
                        {d.open ? (
                            <>
                                {time(d.am[0], (v) =>
                                    update(i, { am: [v, d.am[1]] }),
                                )}
                                <span>–</span>
                                {time(d.am[1], (v) =>
                                    update(i, { am: [d.am[0], v] }),
                                )}
                                {d.pm ? (
                                    <>
                                        <span className="ms-2 text-muted-foreground">
                                            {t('puis')}
                                        </span>
                                        {time(d.pm[0], (v) =>
                                            update(i, { pm: [v, d.pm![1]] }),
                                        )}
                                        <span>–</span>
                                        {time(d.pm[1], (v) =>
                                            update(i, { pm: [d.pm![0], v] }),
                                        )}
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() =>
                                                update(i, { pm: null })
                                            }
                                        >
                                            {t('Journée continue')}
                                        </Button>
                                    </>
                                ) : (
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() =>
                                            update(i, {
                                                pm: ['14:30', '18:30'],
                                            })
                                        }
                                    >
                                        {t("Ajouter l'après-midi")}
                                    </Button>
                                )}
                            </>
                        ) : (
                            <span className="text-muted-foreground">
                                {t('Fermé')}
                            </span>
                        )}
                    </div>
                ))}
            </div>
            <div className="mt-4 flex justify-end">
                <Button onClick={save} disabled={saving}>
                    {t('Enregistrer et continuer')}
                </Button>
            </div>
        </Panel>
    );
}

function TariffsStep({ acts, onDone }: { acts: Act[]; onDone: () => void }) {
    const t = useT();
    const [prices, setPrices] = useState<Record<number, string>>(() =>
        Object.fromEntries(
            acts.map((a) => [a.id, String(a.price_cents / 100)]),
        ),
    );
    const [saving, setSaving] = useState(false);

    const save = async () => {
        setSaving(true);
        try {
            for (const act of acts) {
                const cents = toCents(prices[act.id] ?? '0');
                if (cents === act.price_cents) {
                    continue;
                }
                // The price range follows the new price when it no longer fits (RG-FA-07).
                await postJson('/parametres/actes', {
                    ...act,
                    price_cents: cents,
                    min_price_cents:
                        act.min_price_cents !== null &&
                        act.min_price_cents <= cents
                            ? act.min_price_cents
                            : null,
                    max_price_cents:
                        act.max_price_cents !== null &&
                        act.max_price_cents >= cents
                            ? act.max_price_cents
                            : null,
                });
            }
            onDone();
        } catch (e) {
            toast.error(
                e instanceof HttpError
                    ? e.firstError()
                    : t('Enregistrement impossible.'),
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <Panel title={t('Tarifs des actes')}>
            <p className="mb-3 text-sm text-muted-foreground">
                {t(
                    'Prix de départ proposés par GesDoc : remplacez-les par vos tarifs. Vous pourrez ajouter des actes dans les paramètres.',
                )}
            </p>
            <div className="divide-y rounded-lg border">
                {acts.map((a) => (
                    <div
                        key={a.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                    >
                        <div>
                            <span className="font-mono text-xs text-muted-foreground">
                                {a.code}
                            </span>{' '}
                            {a.label}
                        </div>
                        <div className="flex items-center gap-2">
                            <Input
                                className="w-28 text-end"
                                inputMode="decimal"
                                value={prices[a.id] ?? ''}
                                onChange={(e) =>
                                    setPrices((p) => ({
                                        ...p,
                                        [a.id]: e.target.value,
                                    }))
                                }
                            />
                            <span className="text-muted-foreground">MAD</span>
                        </div>
                    </div>
                ))}
            </div>
            <div className="mt-4 flex justify-end">
                <Button onClick={save} disabled={saving}>
                    {t('Enregistrer et continuer')}
                </Button>
            </div>
        </Panel>
    );
}

type Preview = {
    token: string;
    headers: string[];
    sample: string[][];
    rows: number;
    mapping: Record<string, number | null>;
};
type Report = {
    imported: number;
    duplicates: number;
    errors: { row: number; message: string }[];
};

const FIELD_LABELS: Record<string, string> = {
    last_name: 'Nom',
    first_name: 'Prénom',
    sex: 'Sexe',
    birth_date: 'Date de naissance',
    phone: 'Téléphone',
    cin: 'CIN',
    email: 'E-mail',
    city: 'Ville',
    address: 'Adresse',
    profession: 'Profession',
    coverage_number: "N° d'immatriculation",
    file_number_old: 'Ancien n° de dossier',
};

function ImportStep({ fields }: { fields: string[] }) {
    const t = useT();
    const [preview, setPreview] = useState<Preview | null>(null);
    const [mapping, setMapping] = useState<Record<string, number | null>>({});
    const [busy, setBusy] = useState(false);
    const [report, setReport] = useState<Report | null>(null);

    const upload = async (file: File) => {
        const data = new FormData();
        data.append('file', file);
        setBusy(true);
        setReport(null);
        try {
            const p = await postForm<Preview>('/patients-import/apercu', data);
            setPreview(p);
            setMapping(p.mapping);
        } catch (e) {
            toast.error(
                e instanceof HttpError
                    ? e.firstError()
                    : t('Ce fichier est illisible.'),
            );
        } finally {
            setBusy(false);
        }
    };

    const run = async () => {
        if (!preview) {
            return;
        }
        setBusy(true);
        try {
            setReport(
                await postJson<Report>('/patients-import', {
                    token: preview.token,
                    mapping,
                }),
            );
            setPreview(null);
        } catch (e) {
            toast.error(
                e instanceof HttpError
                    ? e.firstError()
                    : t('Import impossible.'),
            );
        } finally {
            setBusy(false);
        }
    };

    return (
        <Panel title={t('Reprise de vos patients')}>
            <p className="mb-3 text-sm text-muted-foreground">
                {t(
                    "Fichier Excel (.xlsx) ou CSV, une ligne par patient avec une ligne d'en-tête. Seules l'identité et les coordonnées sont reprises ; les doublons sont ignorés.",
                )}
            </p>
            {!preview && (
                <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-sm text-muted-foreground hover:bg-muted/40">
                    <Upload className="size-6" />
                    {busy
                        ? t('Lecture du fichier…')
                        : t('Choisir le fichier des patients')}
                    <input
                        type="file"
                        className="hidden"
                        accept=".xlsx,.csv,.txt"
                        disabled={busy}
                        onChange={(e) =>
                            e.target.files?.[0] && upload(e.target.files[0])
                        }
                    />
                </label>
            )}
            {preview && (
                <div className="grid gap-4">
                    <p className="flex items-center gap-2 text-sm">
                        <FileSpreadsheet className="size-4" />
                        {t(
                            ':n ligne(s) trouvée(s). Vérifiez quelle colonne correspond à chaque information.',
                            { n: preview.rows },
                        )}
                    </p>
                    <div className="grid gap-2 sm:grid-cols-3">
                        {fields.map((f) => (
                            <Field
                                key={f}
                                label={t(FIELD_LABELS[f] ?? f)}
                                required={[
                                    'last_name',
                                    'first_name',
                                    'sex',
                                ].includes(f)}
                            >
                                <NativeSelect
                                    value={mapping[f] ?? ''}
                                    onChange={(e) =>
                                        setMapping((m) => ({
                                            ...m,
                                            [f]:
                                                e.target.value === ''
                                                    ? null
                                                    : Number(e.target.value),
                                        }))
                                    }
                                >
                                    <option value="">
                                        {t('— Ne pas importer —')}
                                    </option>
                                    {preview.headers.map((h, i) => (
                                        <option key={i} value={i}>
                                            {h || t('Colonne :n', { n: i + 1 })}
                                        </option>
                                    ))}
                                </NativeSelect>
                            </Field>
                        ))}
                    </div>
                    <div className="overflow-x-auto rounded-lg border">
                        <table className="w-full text-xs">
                            <thead className="bg-muted/50">
                                <tr>
                                    {preview.headers.map((h, i) => (
                                        <th
                                            key={i}
                                            className="px-2 py-1 text-start font-medium"
                                        >
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {preview.sample.map((row, r) => (
                                    <tr key={r} className="border-t">
                                        {preview.headers.map((_, i) => (
                                            <td key={i} className="px-2 py-1">
                                                {row[i] ?? ''}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button
                            variant="ghost"
                            onClick={() => setPreview(null)}
                        >
                            {t('Changer de fichier')}
                        </Button>
                        <Button onClick={run} disabled={busy}>
                            {busy
                                ? t('Import en cours…')
                                : t('Importer :n patient(s)', {
                                      n: preview.rows,
                                  })}
                        </Button>
                    </div>
                </div>
            )}
            {report && (
                <div className="mt-4 grid gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
                    <p className="font-medium">
                        {t(
                            ':n patient(s) importé(s), :d doublon(s) ignoré(s), :e ligne(s) en erreur.',
                            {
                                n: report.imported,
                                d: report.duplicates,
                                e: report.errors.length,
                            },
                        )}
                    </p>
                    {report.errors.length > 0 && (
                        <ul className="max-h-40 overflow-y-auto text-xs text-muted-foreground">
                            {report.errors.map((e) => (
                                <li key={e.row}>
                                    {t('Ligne :r : :m', {
                                        r: e.row,
                                        m: e.message,
                                    })}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </Panel>
    );
}

Onboarding.layout = {
    breadcrumbs: [{ title: 'Démarrage', href: '/demarrage' }],
};
