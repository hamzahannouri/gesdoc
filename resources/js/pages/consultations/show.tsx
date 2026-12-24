import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarPlus,
    CheckCircle2,
    FilePlus2,
    Lock,
    Pill,
    Plus,
    Printer,
    RotateCcw,
    X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { PrescriptionTemplate } from '@/components/gesdoc/consultation/prescription-editor';
import { PrescriptionEditor } from '@/components/gesdoc/consultation/prescription-editor';
import {
    DictationButton,
    appendDictation,
} from '@/components/gesdoc/dictation-button';
import {
    Field,
    NativeSelect,
    Panel,
    StatusPill,
    Textarea,
} from '@/components/gesdoc/fields';
import { KeyResults, type KeyResult } from '@/components/gesdoc/patient-lab';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    formatDate,
    formatDateTime,
    money,
    toCents,
    useTimezone,
} from '@/lib/format';
import { HttpError, http, postJson } from '@/lib/http';
import { HISTORY_LABELS, useT } from '@/lib/i18n';
import { useHasModule } from '@/lib/platform';
import type { PerformedAct, Prescription } from '@/types/gesdoc';

type Vitals = {
    bp_systolic: number | null;
    bp_diastolic: number | null;
    pulse: number | null;
    temperature: number | null;
    weight: number | null;
    height: number | null;
    spo2: number | null;
    glycemia: number | null;
};
type Consultation = Vitals & {
    id: number;
    status: 'open' | 'closed';
    reason: string | null;
    anamnesis: string | null;
    examination: string | null;
    diagnosis: string | null;
    plan: string | null;
    icd10_codes: string[];
    bmi: number | null;
    free_of_charge_alert: boolean;
    started_at: string;
    closed_at: string | null;
    editable: boolean;
    doctor: string | null;
    addenda: {
        id: number;
        body: string;
        author: string | null;
        created_at: string;
    }[];
    acts: PerformedAct[];
};
type Act = {
    id: number;
    code: string;
    label: string;
    kind: string;
    price_cents: number;
    min_price_cents: number | null;
    max_price_cents: number | null;
};
type DocTemplate = {
    id: number;
    type: string;
    code: string;
    name: string;
    language: string;
    requires_rest_days: boolean;
};
type Props = {
    consultation: Consultation;
    patient: {
        id: number;
        file_number: string;
        full_name: string;
        sex: string;
        age: number | null;
        phone: string | null;
        birth_date: string | null;
        is_minor: boolean;
        coverage_type: string;
    };
    allergies: { id: number; label: string; note: string | null }[];
    history: {
        id: number;
        type: string;
        label: string;
        note: string | null;
        date: string | null;
    }[];
    keyResults: KeyResult[];
    previous: {
        id: number;
        started_at: string;
        doctor: string | null;
        reason: string | null;
        diagnosis: string | null;
        plan: string | null;
        weight: number | null;
        bp_systolic: number | null;
        bp_diastolic: number | null;
    }[];
    prescriptions: Prescription[];
    documents: {
        id: number;
        number: string;
        type: string;
        title: string;
        issued_at: string;
    }[];
    actCatalog: Act[];
    prescriptionTemplates: PrescriptionTemplate[];
    documentTemplates: DocTemplate[];
    appointmentTypes: { id: number; name: string; duration_minutes: number }[];
    thresholds: Record<string, [number, number]>;
    boosterDays: number;
};

const TEXT_FIELDS = [
    'reason',
    'anamnesis',
    'examination',
    'diagnosis',
    'plan',
] as const;
const VITALS: {
    key: keyof Vitals;
    label: string;
    unit: string;
    step: string;
}[] = [
    { key: 'bp_systolic', label: 'TA systolique', unit: 'mmHg', step: '1' },
    { key: 'bp_diastolic', label: 'TA diastolique', unit: 'mmHg', step: '1' },
    { key: 'pulse', label: 'Pouls', unit: 'bpm', step: '1' },
    { key: 'temperature', label: 'Température', unit: '°C', step: '0.1' },
    { key: 'weight', label: 'Poids', unit: 'kg', step: '0.1' },
    { key: 'height', label: 'Taille', unit: 'cm', step: '1' },
    { key: 'spo2', label: 'SpO2', unit: '%', step: '1' },
    { key: 'glycemia', label: 'Glycémie', unit: 'g/L', step: '0.01' },
];
const AUTOSAVE_MS = 30000;

export default function ConsultationShow(props: Props) {
    const { consultation: c, patient, allergies } = props;
    const t = useT();
    const hasModule = useHasModule();
    const tz = useTimezone();
    const editable = c.editable;

    // ---------- Notes + vitals with autosave (RG-CO-04) ----------
    const initial = () =>
        ({
            ...Object.fromEntries(TEXT_FIELDS.map((f) => [f, c[f] ?? ''])),
            ...Object.fromEntries(
                VITALS.map((v) => [
                    v.key,
                    c[v.key] === null || c[v.key] === undefined
                        ? ''
                        : String(c[v.key]),
                ]),
            ),
            icd10: (c.icd10_codes ?? []).join(', '),
        }) as Record<string, string>;
    const [form, setForm] = useState<Record<string, string>>(initial);
    const [bmi, setBmi] = useState<number | null>(c.bmi);
    const [dirty, setDirty] = useState(false);
    const [savedAt, setSavedAt] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const formRef = useRef(form);
    formRef.current = form;
    const dirtyRef = useRef(false);
    dirtyRef.current = dirty;

    const set = (k: string, v: string) => {
        setForm((f) => ({ ...f, [k]: v }));
        setDirty(true);
    };

    const save = useCallback(
        async (autosave: boolean) => {
            if (!editable || !dirtyRef.current) {
                return true;
            }
            const f = formRef.current;
            const body: Record<string, unknown> = { autosave };
            TEXT_FIELDS.forEach((k) => (body[k] = f[k] || null));
            VITALS.forEach(
                (v) =>
                    (body[v.key] = f[v.key] === '' ? null : Number(f[v.key])),
            );
            body.icd10_codes = f.icd10
                .split(/[,;\s]+/)
                .map((x) => x.trim().toUpperCase())
                .filter(Boolean);
            try {
                const res = await http<{
                    saved_at: string;
                    bmi: number | null;
                }>('PUT', `/consultations/${c.id}`, body);
                setSavedAt(res.saved_at);
                setBmi(res.bmi);
                setDirty(false);
                setSaveError(null);

                return true;
            } catch (e) {
                setSaveError(
                    e instanceof HttpError
                        ? e.firstError()
                        : t('Enregistrement impossible (connexion ?)'),
                );

                return false;
            }
        },
        [c.id, editable, t],
    );

    useEffect(() => {
        const id = window.setInterval(() => save(true), AUTOSAVE_MS);
        const beforeUnload = (e: BeforeUnloadEvent) => {
            if (dirtyRef.current) {
                e.preventDefault();
            }
        };
        window.addEventListener('beforeunload', beforeUnload);

        return () => {
            window.clearInterval(id);
            window.removeEventListener('beforeunload', beforeUnload);
        };
    }, [save]);

    const outOfRange = (
        key: string,
        value: string | number | null,
    ): boolean => {
        const range = props.thresholds?.[key];
        if (!range || value === '' || value === null) {
            return false;
        }
        const n = Number(value);

        return n < range[0] || n > range[1];
    };

    const close = async () => {
        if (!(await save(false))) {
            return;
        }
        const active = c.acts.filter((a) => !a.cancelled_at);
        const msg = active.length
            ? t(
                  'Clôturer la consultation ? :n acte(s) partiront à la caisse.',
                  { n: active.length },
              )
            : t(
                  "Aucun acte n'est saisi : la consultation sera signalée comme gratuite à l'accueil. Clôturer quand même ?",
              );
        if (window.confirm(msg)) {
            router.post(`/consultations/${c.id}/close`);
        }
    };

    // ---------- Acts (CO-04, CO-09) ----------
    const [actId, setActId] = useState<number | ''>('');
    const [actPrice, setActPrice] = useState('');
    const [actQty, setActQty] = useState('1');
    const [vaccine, setVaccine] = useState({
        product: '',
        batch: '',
        expiry: '',
        site: '',
        result: '',
    });
    const [actError, setActError] = useState<string | null>(null);
    const selectedAct = props.actCatalog.find((a) => a.id === actId);

    const chooseAct = (id: string) => {
        const act = props.actCatalog.find((a) => String(a.id) === id);
        setActId(act ? act.id : '');
        setActPrice(act ? String(act.price_cents / 100) : '');
        setActQty('1');
        setActError(null);
    };

    const addAct = () => {
        if (!selectedAct) {
            return;
        }
        const details =
            selectedAct.kind === 'vaccination'
                ? vaccine
                : vaccine.result
                  ? { result: vaccine.result }
                  : undefined;
        router.post(
            `/consultations/${c.id}/acts`,
            {
                act_id: selectedAct.id,
                quantity: Number(actQty) || 1,
                unit_price_cents: toCents(actPrice),
                details,
            } as never,
            {
                preserveScroll: true,
                only: ['consultation'],
                onSuccess: () => {
                    setActId('');
                    setVaccine({
                        product: '',
                        batch: '',
                        expiry: '',
                        site: '',
                        result: '',
                    });
                    setActError(null);
                },
                onError: (errs) =>
                    setActError(Object.values(errs)[0] as string),
            },
        );
    };

    const cancelAct = (act: PerformedAct) => {
        const reason = window.prompt(
            act.billed
                ? t(
                      "Cet acte est déjà facturé : un avoir sera créé. Motif de l'annulation :",
                  )
                : t("Motif de l'annulation :"),
        );
        if (reason) {
            router.post(
                `/performed-acts/${act.id}/cancel`,
                { reason },
                { preserveScroll: true, only: ['consultation'] },
            );
        }
    };

    // ---------- Prescriptions ----------
    const [editorOpen, setEditorOpen] = useState(false);
    const [editing, setEditing] = useState<Prescription | null>(null);
    const reloadRx = () =>
        router.reload({ only: ['prescriptions', 'prescriptionTemplates'] });
    const thisVisit = props.prescriptions.filter(
        (p) => p.consultation_id === c.id,
    );
    const earlier = props.prescriptions.filter(
        (p) => p.consultation_id !== c.id && p.status === 'issued',
    );

    // ---------- Documents (CE-01..CE-04) ----------
    const [docOpen, setDocOpen] = useState(false);
    const [doc, setDoc] = useState({
        document_template_id: '',
        rest_starts_on: new Date().toISOString().slice(0, 10),
        rest_days: '',
        recipient: '',
        summary: '',
        text: '',
    });
    const [docError, setDocError] = useState<string | null>(null);
    const docTemplate = props.documentTemplates.find(
        (d) => String(d.id) === doc.document_template_id,
    );

    const createDocument = async () => {
        const win = window.open('about:blank', '_blank');
        try {
            const res = await postJson<{ print_url: string }>(
                `/consultations/${c.id}/documents`,
                {
                    ...doc,
                    document_template_id: Number(doc.document_template_id),
                    rest_days: doc.rest_days ? Number(doc.rest_days) : null,
                },
            );
            if (win) {
                win.location.href = res.print_url;
            }
            setDocOpen(false);
            router.reload({ only: ['documents'] });
        } catch (e) {
            win?.close();
            setDocError(e instanceof HttpError ? e.firstError() : String(e));
        }
    };

    // ---------- Follow-up appointment (CO-05) ----------
    const [fuOpen, setFuOpen] = useState(false);
    const [fu, setFu] = useState({
        starts_at: '',
        appointment_type_id: props.appointmentTypes[0]?.id ?? '',
        reason: t('Contrôle'),
    });
    const [fuConflict, setFuConflict] = useState<string | null>(null);
    const bookFollowUp = async (force = false) => {
        try {
            await postJson(`/consultations/${c.id}/follow-up`, {
                ...fu,
                starts_at: new Date(fu.starts_at).toISOString(),
                force,
            });
            toast.success(t('Rendez-vous de contrôle enregistré.'));
            setFuOpen(false);
            setFuConflict(null);
        } catch (e) {
            if (e instanceof HttpError && e.data.errors?.conflict) {
                setFuConflict(e.data.errors.conflict[0]);
            } else {
                toast.error(
                    e instanceof HttpError ? e.firstError() : String(e),
                );
            }
        }
    };

    // ---------- Addenda ----------
    const [addendum, setAddendum] = useState('');

    const totalActs = c.acts
        .filter((a) => !a.cancelled_at)
        .reduce((s, a) => s + a.total_cents, 0);

    return (
        <>
            <Head title={`${t('Consultation')} · ${patient.full_name}`} />
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-4 md:p-5">
                <div className="z-10 rounded-lg border bg-card shadow-sm lg:sticky lg:top-14">
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                        <div className="min-w-0">
                            <h1 className="text-xl leading-tight font-bold break-words">
                                <Link
                                    href={`/patients/${patient.id}`}
                                    className="hover:underline"
                                >
                                    <bdi>{patient.full_name}</bdi>
                                </Link>
                            </h1>
                            <p className="text-sm text-muted-foreground">
                                {patient.file_number} ·{' '}
                                {patient.sex === 'F'
                                    ? t('Féminin')
                                    : t('Masculin')}
                                {patient.age !== null &&
                                    ` · ${t(':n ans', { n: patient.age })}`}{' '}
                                ·{' '}
                                {t('Consultation du :d', {
                                    d: formatDateTime(c.started_at, tz),
                                })}{' '}
                                · <bdi>{c.doctor}</bdi>
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {editable && (
                                <span
                                    role="status"
                                    className="text-xs text-muted-foreground empty:-me-2"
                                >
                                    {saveError ? (
                                        <span className="font-semibold text-destructive">
                                            {saveError}
                                        </span>
                                    ) : dirty ? (
                                        <span
                                            data-tone="pay"
                                            className="font-semibold text-(--tone)"
                                        >
                                            {t(
                                                'Modifications non enregistrées',
                                            )}
                                        </span>
                                    ) : savedAt ? (
                                        t('Enregistré à :h', {
                                            h: new Date(
                                                savedAt,
                                            ).toLocaleTimeString([], {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                            }),
                                        })
                                    ) : (
                                        ''
                                    )}
                                </span>
                            )}
                            {editable && (
                                <Button
                                    variant="outline"
                                    onClick={() => save(false)}
                                >
                                    {t('Enregistrer')}
                                </Button>
                            )}
                            {patient.coverage_type &&
                                patient.coverage_type !== 'none' && (
                                    <Button variant="outline" asChild>
                                        <a
                                            href={`/consultations/${c.id}/feuille-de-soins`}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            <Printer className="size-4" />{' '}
                                            {t('Feuille de soins')}
                                        </a>
                                    </Button>
                                )}
                            <Button
                                variant="outline"
                                onClick={() => setFuOpen(true)}
                            >
                                <CalendarPlus className="size-4" />{' '}
                                {t('Prochain RDV')}
                            </Button>
                            {c.status === 'open' && (
                                <Button onClick={close}>
                                    <CheckCircle2 className="size-4" />{' '}
                                    {t('Clôturer')}
                                </Button>
                            )}
                            {c.status === 'closed' && (
                                <span className="gd-pill" data-tone="done">
                                    <Lock className="size-3.5" />{' '}
                                    {t('Clôturée')}
                                </span>
                            )}
                        </div>
                    </div>
                    {allergies.length > 0 && (
                        <div className="flex items-center gap-2 rounded-b-[calc(var(--radius)-1px)] bg-red-600 px-4 py-1.5 text-sm font-semibold text-white">
                            <AlertTriangle className="size-4 shrink-0" />
                            <span>
                                {t('Allergies')} :{' '}
                                {allergies.map((a) => a.label).join(', ')}
                            </span>
                        </div>
                    )}
                </div>
                {!editable && c.status === 'closed' && (
                    <p
                        data-tone="planned"
                        className="rounded-lg border border-s-4 border-(--tone) bg-card px-3 py-2 text-sm"
                    >
                        {t(
                            'Consultation verrouillée. Pour compléter, ajoutez une note datée en bas de page.',
                        )}
                    </p>
                )}

                <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
                    <div className="grid min-w-0 gap-3">
                        <Panel title={t('Constantes')}>
                            <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3 md:grid-cols-5">
                                {VITALS.map((v) => {
                                    const bad = outOfRange(v.key, form[v.key]);

                                    return (
                                        <Field
                                            key={v.key}
                                            label={`${t(v.label)} (${v.unit})`}
                                        >
                                            <Input
                                                type="number"
                                                inputMode="decimal"
                                                step={v.step}
                                                disabled={!editable}
                                                value={form[v.key]}
                                                onChange={(e) =>
                                                    set(v.key, e.target.value)
                                                }
                                                onBlur={() => save(true)}
                                                className={
                                                    bad
                                                        ? 'border-red-500 bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-200'
                                                        : ''
                                                }
                                                aria-invalid={bad}
                                            />
                                        </Field>
                                    );
                                })}
                                <Field label={t('IMC')}>
                                    <div
                                        data-tone="missed"
                                        className={`flex h-9 items-center rounded-md border bg-muted px-3 text-sm font-semibold tabular-nums ${outOfRange('bmi', bmi) ? 'border-(--tone) text-(--tone)' : ''}`}
                                    >
                                        {bmi ?? '—'}
                                    </div>
                                </Field>
                            </div>
                        </Panel>

                        <Panel title={t('Observation')}>
                            <div className="grid gap-3">
                                {(
                                    [
                                        ['reason', 'Motif', 2],
                                        ['anamnesis', 'Interrogatoire', 4],
                                        ['examination', 'Examen clinique', 4],
                                        ['diagnosis', 'Diagnostic', 2],
                                        ['plan', 'Conduite à tenir', 3],
                                    ] as const
                                ).map(([k, label, rows]) => (
                                    <Field key={k} label={t(label)}>
                                        <div className="relative">
                                            <Textarea
                                                rows={rows}
                                                disabled={!editable}
                                                value={form[k]}
                                                onChange={(e) =>
                                                    set(k, e.target.value)
                                                }
                                                onBlur={() => save(true)}
                                                className="pe-20"
                                            />
                                            {editable && (
                                                <DictationButton
                                                    className="absolute end-1.5 top-1.5"
                                                    onText={(text) => {
                                                        const value =
                                                            appendDictation(
                                                                formRef.current[
                                                                    k
                                                                ] ?? '',
                                                                text,
                                                            );
                                                        set(k, value);
                                                        formRef.current = {
                                                            ...formRef.current,
                                                            [k]: value,
                                                        };
                                                        dirtyRef.current = true;
                                                        void save(true);
                                                    }}
                                                />
                                            )}
                                        </div>
                                    </Field>
                                ))}
                                <Field
                                    label={t(
                                        'Codes CIM-10 (facultatif, séparés par des virgules)',
                                    )}
                                >
                                    <Input
                                        disabled={!editable}
                                        value={form.icd10}
                                        placeholder="J06.9, I10"
                                        onChange={(e) =>
                                            set('icd10', e.target.value)
                                        }
                                        onBlur={() => save(true)}
                                    />
                                </Field>
                            </div>
                        </Panel>

                        <Panel
                            title={`${t('Actes réalisés')} · ${money(totalActs)}`}
                        >
                            {c.acts.length > 0 && (
                                <ul className="mb-3 divide-y border-b text-sm">
                                    {c.acts.map((a) => (
                                        <li
                                            key={a.id}
                                            className={`flex items-start gap-2 py-1.5 ${a.cancelled_at ? 'line-through opacity-50' : ''}`}
                                        >
                                            <div className="flex-1">
                                                <span className="font-medium">
                                                    {a.label}
                                                </span>{' '}
                                                <span className="text-xs text-muted-foreground">
                                                    {a.code}
                                                </span>
                                                {a.quantity > 1 && (
                                                    <span> × {a.quantity}</span>
                                                )}
                                                {a.details && (
                                                    <div className="text-xs text-muted-foreground">
                                                        {Object.entries(
                                                            a.details,
                                                        )
                                                            .map(
                                                                ([k, v]) =>
                                                                    `${t(k)} : ${v}`,
                                                            )
                                                            .join(' · ')}
                                                    </div>
                                                )}
                                                {a.next_booster_on && (
                                                    <div
                                                        data-tone="confirmed"
                                                        className="text-xs text-(--tone)"
                                                    >
                                                        {t(
                                                            'Rappel prévu le :d',
                                                            {
                                                                d: formatDate(
                                                                    a.next_booster_on,
                                                                    'UTC',
                                                                ),
                                                            },
                                                        )}
                                                    </div>
                                                )}
                                                {a.cancel_reason && (
                                                    <div className="text-xs">
                                                        {t('Annulé')} :{' '}
                                                        {a.cancel_reason}
                                                    </div>
                                                )}
                                            </div>
                                            <span className="font-semibold whitespace-nowrap tabular-nums">
                                                {money(a.total_cents)}
                                            </span>
                                            {a.billed && (
                                                <span
                                                    className="gd-pill"
                                                    data-tone="done"
                                                >
                                                    {t('Facturé')}
                                                </span>
                                            )}
                                            {!a.cancelled_at && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    title={t("Annuler l'acte")}
                                                    aria-label={t(
                                                        "Annuler l'acte",
                                                    )}
                                                    className="size-7 text-muted-foreground hover:text-destructive"
                                                    onClick={() => cancelAct(a)}
                                                >
                                                    <X className="size-4" />
                                                </Button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {(c.status === 'open' || editable) && (
                                <div className="grid gap-2">
                                    <div className="grid gap-2 sm:grid-cols-[1fr_120px_80px_auto]">
                                        <NativeSelect
                                            aria-label={t('Ajouter un acte…')}
                                            value={actId}
                                            onChange={(e) =>
                                                chooseAct(e.target.value)
                                            }
                                        >
                                            <option value="">
                                                {t('Ajouter un acte…')}
                                            </option>
                                            {props.actCatalog.map((a) => (
                                                <option key={a.id} value={a.id}>
                                                    {a.label} ({a.code}) ·{' '}
                                                    {money(a.price_cents)}
                                                </option>
                                            ))}
                                        </NativeSelect>
                                        <Input
                                            type="number"
                                            step="0.01"
                                            placeholder={t('Tarif MAD')}
                                            aria-label={t('Tarif MAD')}
                                            value={actPrice}
                                            disabled={
                                                !selectedAct ||
                                                (selectedAct.min_price_cents ===
                                                    null &&
                                                    selectedAct.max_price_cents ===
                                                        null)
                                            }
                                            onChange={(e) =>
                                                setActPrice(e.target.value)
                                            }
                                            title={
                                                selectedAct
                                                    ? `${money(selectedAct.min_price_cents ?? selectedAct.price_cents)} – ${money(selectedAct.max_price_cents ?? selectedAct.price_cents)}`
                                                    : ''
                                            }
                                        />
                                        <Input
                                            type="number"
                                            min={1}
                                            max={20}
                                            aria-label={t('Quantité')}
                                            value={actQty}
                                            onChange={(e) =>
                                                setActQty(e.target.value)
                                            }
                                            disabled={!selectedAct}
                                        />
                                        <Button
                                            onClick={addAct}
                                            disabled={!selectedAct}
                                        >
                                            <Plus className="size-4" />{' '}
                                            {t('Ajouter')}
                                        </Button>
                                    </div>
                                    {selectedAct?.kind === 'vaccination' && (
                                        <div className="grid gap-2 rounded-md border p-2 sm:grid-cols-4">
                                            <Input
                                                placeholder={t('Vaccin')}
                                                value={vaccine.product}
                                                onChange={(e) =>
                                                    setVaccine({
                                                        ...vaccine,
                                                        product: e.target.value,
                                                    })
                                                }
                                            />
                                            <Input
                                                placeholder={t('N° de lot')}
                                                value={vaccine.batch}
                                                onChange={(e) =>
                                                    setVaccine({
                                                        ...vaccine,
                                                        batch: e.target.value,
                                                    })
                                                }
                                            />
                                            <Input
                                                type="date"
                                                title={t('Date de péremption')}
                                                value={vaccine.expiry}
                                                onChange={(e) =>
                                                    setVaccine({
                                                        ...vaccine,
                                                        expiry: e.target.value,
                                                    })
                                                }
                                            />
                                            <Input
                                                placeholder={t(
                                                    "Site d'injection",
                                                )}
                                                value={vaccine.site}
                                                onChange={(e) =>
                                                    setVaccine({
                                                        ...vaccine,
                                                        site: e.target.value,
                                                    })
                                                }
                                            />
                                            <p className="text-xs text-muted-foreground sm:col-span-4">
                                                {t(
                                                    'Rappel proposé dans :n jours.',
                                                    { n: props.boosterDays },
                                                )}
                                            </p>
                                        </div>
                                    )}
                                    {selectedAct &&
                                        selectedAct.kind !== 'vaccination' &&
                                        selectedAct.kind !== 'consultation' && (
                                            <Input
                                                placeholder={t(
                                                    'Résultat ou compte rendu (facultatif)',
                                                )}
                                                value={vaccine.result}
                                                onChange={(e) =>
                                                    setVaccine({
                                                        ...vaccine,
                                                        result: e.target.value,
                                                    })
                                                }
                                            />
                                        )}
                                    {actError && (
                                        <p className="text-sm text-destructive">
                                            {actError}
                                        </p>
                                    )}
                                </div>
                            )}
                        </Panel>

                        {c.status === 'closed' && (
                            <Panel title={t('Notes complémentaires')}>
                                {c.addenda.map((a) => (
                                    <div
                                        key={a.id}
                                        className="mb-2 rounded-md border-s-2 border-primary bg-muted p-2 text-sm"
                                    >
                                        <div className="text-xs text-muted-foreground">
                                            {formatDateTime(a.created_at, tz)} ·{' '}
                                            {a.author}
                                        </div>
                                        <div className="whitespace-pre-wrap">
                                            {a.body}
                                        </div>
                                    </div>
                                ))}
                                <div className="grid gap-2">
                                    <Textarea
                                        rows={2}
                                        value={addendum}
                                        onChange={(e) =>
                                            setAddendum(e.target.value)
                                        }
                                        placeholder={t(
                                            'Ajouter une note datée et signée',
                                        )}
                                    />
                                    <Button
                                        className="justify-self-end"
                                        disabled={!addendum.trim()}
                                        onClick={() =>
                                            router.post(
                                                `/consultations/${c.id}/addenda`,
                                                { body: addendum },
                                                {
                                                    preserveScroll: true,
                                                    onSuccess: () =>
                                                        setAddendum(''),
                                                },
                                            )
                                        }
                                    >
                                        {t('Ajouter la note')}
                                    </Button>
                                </div>
                            </Panel>
                        )}
                    </div>

                    <div className="grid min-w-0 content-start gap-3">
                        <Panel
                            title={t('Ordonnances')}
                            actions={
                                <Button
                                    size="sm"
                                    onClick={() => {
                                        setEditing(null);
                                        setEditorOpen(true);
                                    }}
                                >
                                    <Pill className="size-4" /> {t('Nouvelle')}
                                </Button>
                            }
                        >
                            {thisVisit.length === 0 && (
                                <p className="text-sm text-muted-foreground">
                                    {t(
                                        'Aucune ordonnance pour cette consultation.',
                                    )}
                                </p>
                            )}
                            <ul className="grid gap-2 text-sm">
                                {thisVisit.map((p) => (
                                    <li
                                        key={p.id}
                                        className={`rounded-md border p-2.5 ${p.status === 'cancelled' ? 'opacity-50' : ''}`}
                                    >
                                        <div className="flex flex-wrap items-center gap-2">
                                            {p.number ? (
                                                <span className="font-semibold">
                                                    {p.number}
                                                </span>
                                            ) : (
                                                <StatusPill
                                                    status="draft"
                                                    label={t('Brouillon')}
                                                />
                                            )}
                                            <span className="text-xs text-muted-foreground">
                                                {t(
                                                    p.type === 'medicaments'
                                                        ? 'Médicaments'
                                                        : p.type === 'biologie'
                                                          ? 'Biologie'
                                                          : 'Imagerie',
                                                )}
                                            </span>
                                            {p.allergy_warnings.length > 0 && (
                                                <AlertTriangle className="size-4 text-red-600" />
                                            )}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {p.lines
                                                .map((l) => l.label)
                                                .join(' · ')}
                                        </div>
                                        <div className="mt-1.5 flex flex-wrap gap-1 empty:hidden">
                                            {p.status === 'draft' && (
                                                <>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 px-2"
                                                        onClick={() => {
                                                            setEditing(p);
                                                            setEditorOpen(true);
                                                        }}
                                                    >
                                                        {t('Modifier')}
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-7 px-2 text-destructive hover:text-destructive"
                                                        onClick={() =>
                                                            router.delete(
                                                                `/prescriptions/${p.id}`,
                                                                {
                                                                    preserveScroll: true,
                                                                    only: [
                                                                        'prescriptions',
                                                                    ],
                                                                },
                                                            )
                                                        }
                                                    >
                                                        {t('Supprimer')}
                                                    </Button>
                                                </>
                                            )}
                                            {p.status === 'issued' && (
                                                <>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 px-2"
                                                        asChild
                                                    >
                                                        <a
                                                            href={`/prescriptions/${p.id}/print`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                        >
                                                            <Printer className="size-3.5" />{' '}
                                                            {t('Imprimer A5')}
                                                        </a>
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 px-2"
                                                        asChild
                                                    >
                                                        <a
                                                            href={`/prescriptions/${p.id}/print?format=a4`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                        >
                                                            A4
                                                        </a>
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-7 px-2"
                                                        onClick={() =>
                                                            window.confirm(
                                                                t(
                                                                    "Créer une correction ? L'ancienne ordonnance sera annulée à la validation de la nouvelle.",
                                                                ),
                                                            ) &&
                                                            router.post(
                                                                `/prescriptions/${p.id}/correct`,
                                                                {},
                                                                {
                                                                    preserveScroll: true,
                                                                    only: [
                                                                        'prescriptions',
                                                                    ],
                                                                },
                                                            )
                                                        }
                                                    >
                                                        {t('Corriger')}
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                            {earlier.length > 0 && (
                                <details className="mt-3 text-sm">
                                    <summary className="cursor-pointer text-muted-foreground">
                                        {t(
                                            'Renouveler une ordonnance précédente',
                                        )}
                                    </summary>
                                    <ul className="mt-2 grid gap-1">
                                        {earlier.slice(0, 10).map((p) => (
                                            <li
                                                key={p.id}
                                                className="flex items-center gap-2"
                                            >
                                                <span className="flex-1 truncate">
                                                    {p.number} ·{' '}
                                                    {p.lines
                                                        .map((l) => l.label)
                                                        .join(', ')}
                                                </span>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="size-7"
                                                    title={t('Renouveler')}
                                                    aria-label={t('Renouveler')}
                                                    onClick={() =>
                                                        router.post(
                                                            `/consultations/${c.id}/prescriptions/${p.id}/renew`,
                                                            {},
                                                            {
                                                                preserveScroll: true,
                                                                only: [
                                                                    'prescriptions',
                                                                ],
                                                            },
                                                        )
                                                    }
                                                >
                                                    <RotateCcw className="size-4" />
                                                </Button>
                                            </li>
                                        ))}
                                    </ul>
                                </details>
                            )}
                        </Panel>

                        <Panel
                            title={t('Certificats et courriers')}
                            actions={
                                hasModule('certificats') && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                            setDocError(null);
                                            setDocOpen(true);
                                        }}
                                    >
                                        <FilePlus2 className="size-4" />{' '}
                                        {t('Nouveau')}
                                    </Button>
                                )
                            }
                        >
                            {props.documents.length === 0 ? (
                                <p className="text-sm text-muted-foreground">
                                    {t('Aucun document.')}
                                </p>
                            ) : (
                                <ul className="grid gap-1 text-sm">
                                    {props.documents.map((d) => (
                                        <li
                                            key={d.id}
                                            className="flex items-center gap-2"
                                        >
                                            <span className="flex-1">
                                                {d.title}{' '}
                                                <span className="text-xs text-muted-foreground">
                                                    {d.number}
                                                </span>
                                            </span>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="size-7"
                                                asChild
                                            >
                                                <a
                                                    href={`/documents/${d.id}/print`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    title={t('Imprimer')}
                                                    aria-label={t('Imprimer')}
                                                >
                                                    <Printer className="size-4" />
                                                </a>
                                            </Button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>

                        <Panel title={t('Derniers résultats clés')}>
                            <KeyResults items={props.keyResults} />
                        </Panel>

                        <Panel title={t('Antécédents')}>
                            {props.history.length === 0 ? (
                                <p className="text-sm text-muted-foreground">
                                    {t('Aucun antécédent renseigné.')}
                                </p>
                            ) : (
                                <ul className="grid gap-1 text-sm">
                                    {props.history.map((h) => (
                                        <li key={h.id}>
                                            <span className="text-muted-foreground">
                                                {t(HISTORY_LABELS[h.type])} :
                                            </span>{' '}
                                            {h.label}
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <Link
                                href={`/patients/${patient.id}`}
                                className="mt-2 inline-block text-sm text-primary underline"
                            >
                                {t('Voir le dossier complet')}
                            </Link>
                        </Panel>

                        <Panel
                            title={t('Consultations précédentes')}
                            flush={props.previous.length > 0}
                        >
                            {props.previous.length === 0 ? (
                                <p className="text-sm text-muted-foreground">
                                    {t('Première consultation.')}
                                </p>
                            ) : (
                                <ul className="divide-y text-sm">
                                    {props.previous.map((p) => (
                                        <li key={p.id} className="px-4 py-2">
                                            <div className="text-xs text-muted-foreground">
                                                <span className="font-semibold text-foreground tabular-nums">
                                                    {formatDate(
                                                        p.started_at,
                                                        tz,
                                                    )}
                                                </span>{' '}
                                                · <bdi>{p.doctor}</bdi>
                                            </div>
                                            {p.reason && <div>{p.reason}</div>}
                                            {p.diagnosis && (
                                                <div className="font-medium">
                                                    {p.diagnosis}
                                                </div>
                                            )}
                                            {(p.weight || p.bp_systolic) && (
                                                <div
                                                    dir="ltr"
                                                    className="text-xs text-muted-foreground rtl:text-right"
                                                >
                                                    {p.weight
                                                        ? `${p.weight} kg`
                                                        : ''}{' '}
                                                    {p.bp_systolic
                                                        ? `· TA ${p.bp_systolic}/${p.bp_diastolic}`
                                                        : ''}
                                                </div>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    </div>
                </div>
            </div>

            <PrescriptionEditor
                open={editorOpen}
                onOpenChange={setEditorOpen}
                consultationId={c.id}
                prescription={editing}
                templates={props.prescriptionTemplates}
                allergies={allergies}
                onSaved={reloadRx}
            />

            <Dialog open={docOpen} onOpenChange={setDocOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{t('Nouveau document')}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <Field label={t('Modèle')} required>
                            <NativeSelect
                                value={doc.document_template_id}
                                onChange={(e) =>
                                    setDoc({
                                        ...doc,
                                        document_template_id: e.target.value,
                                    })
                                }
                            >
                                <option value="">{t('Choisir…')}</option>
                                {props.documentTemplates.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.name} ({d.language.toUpperCase()})
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        {docTemplate?.requires_rest_days && (
                            <div className="grid grid-cols-2 gap-3">
                                <Field label={t('Début du repos')} required>
                                    <Input
                                        type="date"
                                        value={doc.rest_starts_on}
                                        onChange={(e) =>
                                            setDoc({
                                                ...doc,
                                                rest_starts_on: e.target.value,
                                            })
                                        }
                                    />
                                </Field>
                                <Field label={t('Nombre de jours')} required>
                                    <Input
                                        type="number"
                                        min={1}
                                        value={doc.rest_days}
                                        onChange={(e) =>
                                            setDoc({
                                                ...doc,
                                                rest_days: e.target.value,
                                            })
                                        }
                                    />
                                </Field>
                            </div>
                        )}
                        {docTemplate?.type === 'lettre' && (
                            <>
                                <Field label={t('Destinataire')}>
                                    <Input
                                        value={doc.recipient}
                                        onChange={(e) =>
                                            setDoc({
                                                ...doc,
                                                recipient: e.target.value,
                                            })
                                        }
                                        placeholder={t('Cher confrère…')}
                                    />
                                </Field>
                                <Field label={t('Résumé clinique')}>
                                    <Textarea
                                        rows={4}
                                        value={doc.summary}
                                        onChange={(e) =>
                                            setDoc({
                                                ...doc,
                                                summary: e.target.value,
                                            })
                                        }
                                    />
                                </Field>
                            </>
                        )}
                        {docTemplate && docTemplate.type !== 'lettre' && (
                            <Field label={t('Texte libre (facultatif)')}>
                                <Textarea
                                    rows={3}
                                    value={doc.text}
                                    onChange={(e) =>
                                        setDoc({ ...doc, text: e.target.value })
                                    }
                                />
                            </Field>
                        )}
                        {docError && (
                            <p className="text-sm text-destructive">
                                {docError}
                            </p>
                        )}
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDocOpen(false)}
                        >
                            {t('Annuler')}
                        </Button>
                        <Button
                            disabled={!doc.document_template_id}
                            onClick={createDocument}
                        >
                            <Printer className="size-4" />{' '}
                            {t('Créer et imprimer')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={fuOpen} onOpenChange={setFuOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('Prochain rendez-vous')}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <Field label={t('Date et heure')} required>
                            <Input
                                type="datetime-local"
                                step={300}
                                value={fu.starts_at}
                                onChange={(e) => {
                                    setFu({ ...fu, starts_at: e.target.value });
                                    setFuConflict(null);
                                }}
                            />
                        </Field>
                        <Field label={t('Type')}>
                            <NativeSelect
                                value={fu.appointment_type_id}
                                onChange={(e) =>
                                    setFu({
                                        ...fu,
                                        appointment_type_id: Number(
                                            e.target.value,
                                        ),
                                    })
                                }
                            >
                                {props.appointmentTypes.map((ty) => (
                                    <option key={ty.id} value={ty.id}>
                                        {ty.name}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        <Field label={t('Motif')}>
                            <Input
                                value={fu.reason}
                                onChange={(e) =>
                                    setFu({ ...fu, reason: e.target.value })
                                }
                            />
                        </Field>
                        {fuConflict && (
                            <p
                                role="alert"
                                data-tone="missed"
                                className="rounded-md border border-(--tone) p-2 text-sm font-medium text-(--tone)"
                            >
                                {fuConflict}
                            </p>
                        )}
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setFuOpen(false)}
                        >
                            {t('Annuler')}
                        </Button>
                        {fuConflict ? (
                            <Button
                                variant="destructive"
                                onClick={() => bookFollowUp(true)}
                            >
                                {t('Forcer le surbooking')}
                            </Button>
                        ) : (
                            <Button
                                disabled={!fu.starts_at}
                                onClick={() => bookFollowUp(false)}
                            >
                                {t('Enregistrer')}
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

ConsultationShow.layout = {
    breadcrumbs: [
        { title: "Salle d'attente", href: '/salle-attente' },
        { title: 'Consultation', href: '#' },
    ],
};
