import { AlertTriangle, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Field, NativeSelect, Textarea } from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { getJson, HttpError, http, postJson, qs } from '@/lib/http';
import { useT } from '@/lib/i18n';
import type { Prescription, PrescriptionLine } from '@/types/gesdoc';

export type PrescriptionTemplate = {
    id: number;
    name: string;
    type: Prescription['type'];
    lines: PrescriptionLine[];
};

type Medication = {
    id: number;
    name: string;
    dci: string | null;
    dosage: string | null;
    form: string | null;
    presentation: string | null;
};
type Exam = { id: number; type: string; code: string; label: string };

const FREQUENCIES = [
    '1 fois par jour',
    '2 fois par jour',
    '3 fois par jour',
    '4 fois par jour',
    'si besoin',
];
const MOMENTS = [
    'le matin',
    'le soir',
    'matin et soir',
    'avant les repas',
    'pendant les repas',
    'après les repas',
    'au coucher',
];
const DURATIONS = [
    '3 jours',
    '5 jours',
    '7 jours',
    '10 jours',
    '15 jours',
    '1 mois',
    '3 mois',
];

function emptyLine(): PrescriptionLine {
    return {
        label: '',
        dose: '',
        frequency: '',
        moment: '',
        duration: '',
        route: '',
        instructions: '',
    };
}

/** OR-01 to OR-06: drafting a prescription (drugs, biology or imaging). */
export function PrescriptionEditor({
    open,
    onOpenChange,
    consultationId,
    prescription,
    templates,
    allergies,
    onSaved,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    consultationId: number;
    prescription: Prescription | null;
    templates: PrescriptionTemplate[];
    allergies: { label: string }[];
    onSaved: () => void;
}) {
    const t = useT();
    const [type, setType] = useState<Prescription['type']>('medicaments');
    const [language, setLanguage] = useState<'fr' | 'ar'>('fr');
    const [notes, setNotes] = useState('');
    const [lines, setLines] = useState<PrescriptionLine[]>([emptyLine()]);
    const [warnings, setWarnings] = useState<
        { line: string; allergy: string }[]
    >([]);
    const [errors, setErrors] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [current, setCurrent] = useState<Prescription | null>(null);

    useEffect(() => {
        if (!open) {
            return;
        }
        setCurrent(prescription);
        setType(prescription?.type ?? 'medicaments');
        setLanguage(prescription?.language ?? 'fr');
        setNotes(prescription?.notes ?? '');
        setLines(
            prescription?.lines.length
                ? prescription.lines.map((l) => ({ ...l }))
                : [emptyLine()],
        );
        setWarnings(prescription?.allergy_warnings ?? []);
        setErrors(null);
    }, [open, prescription]);

    // Client-side allergy hint while typing (the server re-checks on save).
    const clientWarnings = lines.flatMap((l) =>
        allergies
            .filter((a) => {
                const words = a.label
                    .toLowerCase()
                    .split(/[^\p{L}\d]+/u)
                    .filter((w) => w.length >= 4);

                return words.some((w) => l.label.toLowerCase().includes(w));
            })
            .map((a) => ({ line: l.label, allergy: a.label })),
    );
    const allWarnings = [
        ...warnings,
        ...clientWarnings.filter(
            (c) =>
                !warnings.some(
                    (w) => w.line === c.line && w.allergy === c.allergy,
                ),
        ),
    ];

    const update = (i: number, patch: Partial<PrescriptionLine>) =>
        setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

    const applyTemplate = (id: string) => {
        const tpl = templates.find((x) => String(x.id) === id);
        if (tpl) {
            setType(tpl.type);
            setLines([
                ...lines.filter((l) => l.label.trim()),
                ...tpl.lines.map((l) => ({ ...l, id: undefined })),
            ]);
        }
    };

    const payload = () => ({
        type,
        language,
        notes: notes || null,
        lines: lines.filter((l) => l.label.trim()),
    });

    const save = async (): Promise<Prescription | null> => {
        setBusy(true);
        setErrors(null);
        try {
            const res = current
                ? await http<{ prescription: Prescription }>(
                      'PUT',
                      `/prescriptions/${current.id}`,
                      payload(),
                  )
                : await postJson<{ prescription: Prescription }>(
                      `/consultations/${consultationId}/prescriptions`,
                      payload(),
                  );
            setCurrent(res.prescription);
            setWarnings(res.prescription.allergy_warnings);
            onSaved();

            return res.prescription;
        } catch (e) {
            setErrors(e instanceof HttpError ? e.firstError() : String(e));

            return null;
        } finally {
            setBusy(false);
        }
    };

    const issueAndPrint = async (format: 'a5' | 'a4') => {
        const saved = await save();
        if (!saved) {
            return;
        }
        if (
            allWarnings.length &&
            !window.confirm(
                t(
                    'Attention : une ligne correspond à une allergie connue. Valider quand même ?',
                ),
            )
        ) {
            return;
        }
        // Open the window first so the browser does not block it as a pop-up.
        const win = window.open('about:blank', '_blank');
        try {
            const res = await postJson<{ print_url: string }>(
                `/prescriptions/${saved.id}/issue`,
            );
            const url = `${res.print_url}${format === 'a4' ? '?format=a4' : ''}`;
            if (win) {
                win.location.href = url;
            } else {
                window.open(url, '_blank');
            }
            toast.success(t('Ordonnance validée.'));
            onSaved();
            onOpenChange(false);
        } catch (e) {
            win?.close();
            setErrors(e instanceof HttpError ? e.firstError() : String(e));
        }
    };

    const saveAsTemplate = async () => {
        const name = window.prompt(t('Nom du modèle'));
        if (!name) {
            return;
        }
        try {
            await postJson('/prescription-templates', {
                name,
                type,
                shared: false,
                lines: payload().lines,
            });
            toast.success(t('Modèle enregistré.'));
            onSaved();
        } catch (e) {
            toast.error(e instanceof HttpError ? e.firstError() : String(e));
        }
    };

    const relevantTemplates = templates.filter((x) => x.type === type);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>
                        {current?.replaces_id
                            ? t("Correction d'ordonnance")
                            : t('Ordonnance')}
                    </DialogTitle>
                </DialogHeader>
                <div className="grid gap-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field label={t('Type')}>
                            <NativeSelect
                                value={type}
                                onChange={(e) =>
                                    setType(
                                        e.target.value as Prescription['type'],
                                    )
                                }
                            >
                                <option value="medicaments">
                                    {t('Médicaments')}
                                </option>
                                <option value="biologie">
                                    {t('Biologie')}
                                </option>
                                <option value="imagerie">
                                    {t('Imagerie')}
                                </option>
                            </NativeSelect>
                        </Field>
                        <Field label={t("Langue de l'ordonnance")}>
                            <NativeSelect
                                value={language}
                                onChange={(e) =>
                                    setLanguage(e.target.value as 'fr' | 'ar')
                                }
                            >
                                <option value="fr">Français</option>
                                <option value="ar">العربية</option>
                            </NativeSelect>
                        </Field>
                        <Field label={t('Modèle')}>
                            <NativeSelect
                                value=""
                                onChange={(e) => applyTemplate(e.target.value)}
                                disabled={!relevantTemplates.length}
                            >
                                <option value="">
                                    {relevantTemplates.length
                                        ? t('Ajouter un modèle…')
                                        : t('Aucun modèle')}
                                </option>
                                {relevantTemplates.map((x) => (
                                    <option key={x.id} value={x.id}>
                                        {x.name}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                    </div>

                    {allWarnings.length > 0 && (
                        <div className="flex items-start gap-2 rounded-md bg-red-600 p-3 text-sm text-white">
                            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                            <div>
                                {allWarnings.map((w, i) => (
                                    <div key={i}>
                                        {t(
                                            '« :line » : allergie connue à :allergy',
                                            {
                                                line: w.line,
                                                allergy: w.allergy,
                                            },
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="grid gap-2">
                        {lines.map((line, i) => (
                            <div
                                key={i}
                                className="grid gap-2 rounded-lg border p-3"
                            >
                                <div className="flex gap-2">
                                    <div className="flex-1">
                                        {type === 'medicaments' ? (
                                            <MedicationInput
                                                value={line.label}
                                                onChange={(label, med) =>
                                                    update(i, {
                                                        label,
                                                        medication_id:
                                                            med?.id ?? null,
                                                    })
                                                }
                                            />
                                        ) : (
                                            <ExamInput
                                                type={type}
                                                value={line.label}
                                                onChange={(label, exam) =>
                                                    update(i, {
                                                        label,
                                                        exam_id:
                                                            exam?.id ?? null,
                                                    })
                                                }
                                            />
                                        )}
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        onClick={() =>
                                            setLines(
                                                lines.length > 1
                                                    ? lines.filter(
                                                          (_, j) => j !== i,
                                                      )
                                                    : [emptyLine()],
                                            )
                                        }
                                        title={t('Supprimer la ligne')}
                                    >
                                        <Trash2 className="size-4" />
                                    </Button>
                                </div>
                                {type === 'medicaments' ? (
                                    <div className="grid gap-2 sm:grid-cols-4">
                                        <Input
                                            placeholder={t(
                                                'Dose (ex. 1 comprimé)',
                                            )}
                                            value={line.dose ?? ''}
                                            onChange={(e) =>
                                                update(i, {
                                                    dose: e.target.value,
                                                })
                                            }
                                        />
                                        <ComboInput
                                            list="gd-freq"
                                            placeholder={t('Fréquence')}
                                            value={line.frequency ?? ''}
                                            onChange={(v) =>
                                                update(i, { frequency: v })
                                            }
                                        />
                                        <ComboInput
                                            list="gd-moment"
                                            placeholder={t('Moment')}
                                            value={line.moment ?? ''}
                                            onChange={(v) =>
                                                update(i, { moment: v })
                                            }
                                        />
                                        <ComboInput
                                            list="gd-duration"
                                            placeholder={t('Durée')}
                                            value={line.duration ?? ''}
                                            onChange={(v) =>
                                                update(i, { duration: v })
                                            }
                                        />
                                    </div>
                                ) : null}
                                <Input
                                    placeholder={t('Consignes particulières')}
                                    value={line.instructions ?? ''}
                                    onChange={(e) =>
                                        update(i, {
                                            instructions: e.target.value,
                                        })
                                    }
                                />
                            </div>
                        ))}
                        <Button
                            type="button"
                            variant="outline"
                            className="justify-self-start"
                            onClick={() => setLines([...lines, emptyLine()])}
                        >
                            <Plus className="size-4" /> {t('Ajouter une ligne')}
                        </Button>
                    </div>
                    <Field label={t("Note en bas de l'ordonnance")}>
                        <Textarea
                            rows={2}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                        />
                    </Field>
                    {errors && (
                        <p className="text-sm text-destructive">{errors}</p>
                    )}
                    <datalist id="gd-freq">
                        {FREQUENCIES.map((f) => (
                            <option key={f} value={f} />
                        ))}
                    </datalist>
                    <datalist id="gd-moment">
                        {MOMENTS.map((f) => (
                            <option key={f} value={f} />
                        ))}
                    </datalist>
                    <datalist id="gd-duration">
                        {DURATIONS.map((f) => (
                            <option key={f} value={f} />
                        ))}
                    </datalist>
                </div>
                <DialogFooter className="flex-wrap gap-2">
                    <Button
                        variant="ghost"
                        onClick={saveAsTemplate}
                        disabled={busy}
                    >
                        <Save className="size-4" />{' '}
                        {t('Enregistrer comme modèle')}
                    </Button>
                    <Button
                        variant="outline"
                        onClick={async () =>
                            (await save()) && onOpenChange(false)
                        }
                        disabled={busy}
                    >
                        {t('Enregistrer le brouillon')}
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => issueAndPrint('a4')}
                        disabled={busy}
                    >
                        {t('Valider et imprimer A4')}
                    </Button>
                    <Button onClick={() => issueAndPrint('a5')} disabled={busy}>
                        {t('Valider et imprimer A5')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function ComboInput({
    list,
    value,
    onChange,
    placeholder,
}: {
    list: string;
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
}) {
    return (
        <Input
            list={list}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
        />
    );
}

function useSearch<T>(url: (term: string) => string | null, term: string) {
    const [results, setResults] = useState<T[]>([]);
    const timer = useRef<number | undefined>(undefined);
    useEffect(() => {
        window.clearTimeout(timer.current);
        const u = url(term);
        if (!u) {
            setResults([]);

            return;
        }
        timer.current = window.setTimeout(async () => {
            try {
                setResults(await getJson<T[]>(u));
            } catch {
                setResults([]);
            }
        }, 200);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [term]);

    return [results, setResults] as const;
}

function MedicationInput({
    value,
    onChange,
}: {
    value: string;
    onChange: (label: string, med: Medication | null) => void;
}) {
    const t = useT();
    const [focus, setFocus] = useState(false);
    const [results, setResults] = useSearch<Medication>(
        (q) =>
            q.trim().length >= 2 ? `/medications/search${qs({ q })}` : null,
        value,
    );

    return (
        <div className="relative">
            <Input
                placeholder={t('Médicament (nom commercial ou DCI)')}
                value={value}
                onFocus={() => setFocus(true)}
                onBlur={() => setTimeout(() => setFocus(false), 150)}
                onChange={(e) => onChange(e.target.value, null)}
            />
            {focus && results.length > 0 && (
                <ul className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-md border bg-popover text-sm shadow-md">
                    {results.map((m) => {
                        const label = [m.name, m.dosage, m.form]
                            .filter(Boolean)
                            .join(' ');

                        return (
                            <li key={m.id}>
                                <button
                                    type="button"
                                    className="w-full px-3 py-1.5 text-start hover:bg-muted"
                                    onMouseDown={() => {
                                        onChange(label, m);
                                        setResults([]);
                                    }}
                                >
                                    <div className="font-medium">{label}</div>
                                    <div className="text-xs text-muted-foreground">
                                        {m.dci}{' '}
                                        {m.presentation
                                            ? `· ${m.presentation}`
                                            : ''}
                                    </div>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

function ExamInput({
    type,
    value,
    onChange,
}: {
    type: string;
    value: string;
    onChange: (label: string, exam: Exam | null) => void;
}) {
    const t = useT();
    const [focus, setFocus] = useState(false);
    const [results, setResults] = useSearch<Exam>(
        (q) => `/exams/search${qs({ q, type })}`,
        value,
    );

    return (
        <div className="relative">
            <Input
                placeholder={
                    type === 'biologie'
                        ? t('Analyse (ex. NFS, glycémie à jeun)')
                        : t('Examen (ex. radio thorax, échographie)')
                }
                value={value}
                onFocus={() => setFocus(true)}
                onBlur={() => setTimeout(() => setFocus(false), 150)}
                onChange={(e) => onChange(e.target.value, null)}
            />
            {focus && results.length > 0 && (
                <ul className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-md border bg-popover text-sm shadow-md">
                    {results.map((x) => (
                        <li key={x.id}>
                            <button
                                type="button"
                                className="w-full px-3 py-1.5 text-start hover:bg-muted"
                                onMouseDown={() => {
                                    onChange(x.label, x);
                                    setResults([]);
                                }}
                            >
                                {x.label}{' '}
                                <span className="text-xs text-muted-foreground">
                                    {x.code}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
