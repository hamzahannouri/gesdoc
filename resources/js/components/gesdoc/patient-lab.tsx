import { router } from '@inertiajs/react';
import { History, Plus, Target } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Empty, Field, NativeSelect, Panel } from '@/components/gesdoc/fields';
import type { PatientFileRow } from '@/components/gesdoc/patient-files';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatDate } from '@/lib/format';
import { useLocale, useT } from '@/lib/i18n';

type Range = { low: number | null; high: number | null } | null;
export type LabTestRow = {
    id: number;
    code: string;
    name: string;
    name_ar: string | null;
    unit: string;
    units: string[];
    decimals: number;
    key: boolean;
    own: boolean;
    range: Range;
    target: Range;
};
export type LabResultRow = {
    id: number;
    lab_test_id: number;
    sampled_on: string;
    value: number;
    unit: string;
    value_ref: number;
    file: { id: number; title: string } | null;
    entered_by: string | null;
    entered_at: string;
    history: {
        value: number;
        unit: string;
        sampled_on: string;
        by: string;
        at: string;
        reason: string;
    }[];
};
export type KeyResult = {
    code: string;
    name: string;
    value: number;
    unit: string;
    sampled_on: string;
    flag: 'low' | 'high' | null;
};

const today = () => new Date().toISOString().slice(0, 10);
const flagOf = (v: number, r: Range) =>
    !r
        ? null
        : r.low !== null && v < r.low
          ? 'low'
          : r.high !== null && v > r.high
            ? 'high'
            : null;
const flagClass = (f: string | null) =>
    f === 'high'
        ? 'text-red-600 font-semibold'
        : f === 'low'
          ? 'text-blue-600 font-semibold'
          : '';

/** DO-07: last value of each key test, coloured when out of the normal values. */
export function KeyResults({ items }: { items: KeyResult[] }) {
    const t = useT();
    if (items.length === 0) {
        return (
            <p className="text-sm text-muted-foreground">
                {t('Aucun résultat saisi.')}
            </p>
        );
    }

    return (
        <ul className="grid gap-1 text-sm">
            {items.map((r) => (
                <li
                    key={r.code}
                    className="flex items-baseline justify-between gap-2"
                >
                    <span className="text-muted-foreground">{r.name}</span>
                    <span>
                        <span className={flagClass(r.flag)}>
                            {r.value} {r.unit}
                            {r.flag === 'high'
                                ? ' ↑'
                                : r.flag === 'low'
                                  ? ' ↓'
                                  : ''}
                        </span>
                        <span className="ms-2 text-xs text-muted-foreground">
                            {formatDate(r.sampled_on, 'UTC')}
                        </span>
                    </span>
                </li>
            ))}
        </ul>
    );
}

const testName = (test: LabTestRow, locale: string) =>
    locale === 'ar' && test.name_ar ? test.name_ar : test.name;

/** DO-05 and DO-06: results by test, with curves against the normal values and the patient's own objective. */
export function LabPanel({
    patientId,
    tests,
    results,
    files,
    canCorrect,
    onOpenFile,
}: {
    patientId: number;
    tests: LabTestRow[];
    results: LabResultRow[];
    files: PatientFileRow[];
    canCorrect: boolean;
    onOpenFile: (id: number) => void;
}) {
    const t = useT();
    const { locale } = useLocale();
    const [entering, setEntering] = useState(false);
    const [period, setPeriod] = useState('12');
    const [correcting, setCorrecting] = useState<LabResultRow | null>(null);
    const [targetFor, setTargetFor] = useState<LabTestRow | null>(null);

    const byTest = useMemo(() => {
        const map = new Map<number, LabResultRow[]>();
        results.forEach((r) =>
            map.set(r.lab_test_id, [...(map.get(r.lab_test_id) ?? []), r]),
        );

        return map;
    }, [results]);
    const since =
        period === 'all'
            ? ''
            : new Date(Date.now() - Number(period) * 30.44 * 86400000)
                  .toISOString()
                  .slice(0, 10);
    const withResults = tests.filter((x) => byTest.has(x.id));

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
                <Button onClick={() => setEntering(true)}>
                    <Plus className="size-4" /> {t('Saisir des résultats')}
                </Button>
                <NativeSelect
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    className="ms-auto w-40"
                >
                    <option value="12">{t('12 derniers mois')}</option>
                    <option value="36">{t('3 dernières années')}</option>
                    <option value="all">{t('Tout l’historique')}</option>
                </NativeSelect>
            </div>
            {withResults.length === 0 ? (
                <Empty>{t('Aucun résultat saisi.')}</Empty>
            ) : (
                <div className="grid gap-4 xl:grid-cols-2">
                    {withResults.map((test) => {
                        const all = byTest.get(test.id) ?? [];
                        const rows = all.filter(
                            (r) => !since || r.sampled_on >= since,
                        );

                        return (
                            <Panel
                                key={test.id}
                                title={
                                    <span>
                                        {testName(test, locale)}{' '}
                                        <span className="text-sm font-normal text-muted-foreground">
                                            ({test.unit})
                                        </span>
                                    </span>
                                }
                                actions={
                                    canCorrect && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => setTargetFor(test)}
                                            title={t(
                                                'Objectif pour ce patient',
                                            )}
                                        >
                                            <Target className="size-4" />{' '}
                                            {test.target
                                                ? `${test.target.low ?? '…'} – ${test.target.high ?? '…'}`
                                                : t('Objectif')}
                                        </Button>
                                    )
                                }
                            >
                                {rows.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">
                                        {t('Pas de valeur sur cette période.')}
                                    </p>
                                ) : (
                                    <LabChart
                                        test={test}
                                        rows={rows}
                                        onOpenFile={onOpenFile}
                                    />
                                )}
                                <table className="mt-2 w-full text-sm">
                                    <tbody>
                                        {[...rows].reverse().map((r) => {
                                            const f = flagOf(
                                                r.value_ref,
                                                test.range,
                                            );

                                            return (
                                                <tr
                                                    key={r.id}
                                                    className="border-t"
                                                >
                                                    <td className="py-1">
                                                        {formatDate(
                                                            r.sampled_on,
                                                            'UTC',
                                                        )}
                                                    </td>
                                                    <td
                                                        className={`py-1 text-end tabular-nums ${flagClass(f)}`}
                                                    >
                                                        {r.value} {r.unit}
                                                        {r.unit !==
                                                            test.unit && (
                                                            <span className="ms-1 text-xs font-normal text-muted-foreground">
                                                                ({r.value_ref}{' '}
                                                                {test.unit})
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="py-1 ps-2 text-xs text-muted-foreground">
                                                        {r.file ? (
                                                            <button
                                                                type="button"
                                                                className="text-primary underline"
                                                                onClick={() =>
                                                                    onOpenFile(
                                                                        r.file!
                                                                            .id,
                                                                    )
                                                                }
                                                            >
                                                                {r.file.title}
                                                            </button>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </td>
                                                    <td
                                                        className="py-1 text-end text-xs text-muted-foreground"
                                                        title={`${r.entered_by ?? ''} · ${formatDate(r.entered_at, 'UTC')}`}
                                                    >
                                                        {r.history.length >
                                                            0 && (
                                                            <History
                                                                className="me-1 inline size-3"
                                                                aria-label={t(
                                                                    'Corrigé',
                                                                )}
                                                            />
                                                        )}
                                                        {canCorrect && (
                                                            <button
                                                                type="button"
                                                                className="underline"
                                                                onClick={() =>
                                                                    setCorrecting(
                                                                        r,
                                                                    )
                                                                }
                                                            >
                                                                {t('Corriger')}
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </Panel>
                        );
                    })}
                </div>
            )}
            {entering && (
                <LabEntryDialog
                    patientId={patientId}
                    tests={tests}
                    files={files}
                    onClose={() => setEntering(false)}
                />
            )}
            {correcting && (
                <CorrectDialog
                    result={correcting}
                    test={tests.find((x) => x.id === correcting.lab_test_id)!}
                    onClose={() => setCorrecting(null)}
                />
            )}
            {targetFor && (
                <TargetDialog
                    patientId={patientId}
                    test={targetFor}
                    onClose={() => setTargetFor(null)}
                />
            )}
        </div>
    );
}

/** RG-DO-05: one point per sample over the period, the normal band and the patient's objective; a click opens the source document. */
function LabChart({
    test,
    rows,
    onOpenFile,
}: {
    test: LabTestRow;
    rows: LabResultRow[];
    onOpenFile: (id: number) => void;
}) {
    const t = useT();
    const W = 520;
    const H = 180;
    const P = { l: 40, r: 12, t: 10, b: 24 };
    const values = rows.map((r) => r.value_ref);
    const bounds = [
        ...values,
        test.range?.low,
        test.range?.high,
        test.target?.low,
        test.target?.high,
    ].filter((v): v is number => v !== null && v !== undefined);
    let lo = Math.min(...bounds);
    let hi = Math.max(...bounds);
    if (lo === hi) {
        lo -= 1;
        hi += 1;
    }
    const pad = (hi - lo) * 0.1;
    lo = Math.max(0, lo - pad);
    hi += pad;
    const times = rows.map((r) => new Date(r.sampled_on).getTime());
    const t0 = Math.min(...times);
    const t1 = Math.max(...times);
    const x = (ms: number) =>
        t1 === t0
            ? (P.l + W - P.r) / 2
            : P.l + ((ms - t0) / (t1 - t0)) * (W - P.l - P.r);
    const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
    const band = (r: Range) =>
        r ? { top: y(r.high ?? hi), bottom: y(r.low ?? lo) } : null;
    const normal = band(test.range);
    const target = band(test.target);
    const ticks = [lo, (lo + hi) / 2, hi];

    return (
        <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full"
            role="img"
            aria-label={test.name}
        >
            {normal && (
                <rect
                    x={P.l}
                    y={normal.top}
                    width={W - P.l - P.r}
                    height={Math.max(0, normal.bottom - normal.top)}
                    className="fill-emerald-500/10"
                />
            )}
            {target && (
                <rect
                    x={P.l}
                    y={target.top}
                    width={W - P.l - P.r}
                    height={Math.max(0, target.bottom - target.top)}
                    className="fill-sky-500/10 stroke-sky-500/60"
                    strokeDasharray="4 3"
                />
            )}
            {ticks.map((v) => (
                <g key={v}>
                    <line
                        x1={P.l}
                        x2={W - P.r}
                        y1={y(v)}
                        y2={y(v)}
                        className="stroke-border"
                    />
                    <text
                        x={P.l - 4}
                        y={y(v) + 4}
                        textAnchor="end"
                        className="fill-muted-foreground text-[10px]"
                    >
                        {v.toFixed(test.decimals)}
                    </text>
                </g>
            ))}
            <text
                x={P.l}
                y={H - 6}
                className="fill-muted-foreground text-[10px]"
            >
                {formatDate(rows[0].sampled_on, 'UTC')}
            </text>
            <text
                x={W - P.r}
                y={H - 6}
                textAnchor="end"
                className="fill-muted-foreground text-[10px]"
            >
                {formatDate(rows[rows.length - 1].sampled_on, 'UTC')}
            </text>
            <polyline
                fill="none"
                className="stroke-primary"
                strokeWidth={2}
                points={rows
                    .map((r, i) => `${x(times[i])},${y(r.value_ref)}`)
                    .join(' ')}
            />
            {rows.map((r, i) => {
                const f = flagOf(r.value_ref, test.range);

                return (
                    <circle
                        key={r.id}
                        cx={x(times[i])}
                        cy={y(r.value_ref)}
                        r={5}
                        className={`${f === 'high' ? 'fill-red-600' : f === 'low' ? 'fill-blue-600' : 'fill-primary'} ${r.file ? 'cursor-pointer' : ''}`}
                        onClick={() => r.file && onOpenFile(r.file.id)}
                    >
                        <title>{`${formatDate(r.sampled_on, 'UTC')} : ${r.value} ${r.unit}${r.file ? ` · ${t('ouvrir le document')}` : ''}`}</title>
                    </circle>
                );
            })}
        </svg>
    );
}

type EntryRow = { lab_test_id: number; value: string; unit: string };

/** DO-05: several values of one report at once, attached to the scanned report. */
export function LabEntryDialog({
    patientId,
    tests,
    files,
    onClose,
}: {
    patientId: number;
    tests: LabTestRow[];
    files: PatientFileRow[];
    onClose: () => void;
}) {
    const t = useT();
    const { locale } = useLocale();
    const keyTests = tests.filter((x) => x.key);
    const [sampledOn, setSampledOn] = useState(today());
    const [fileId, setFileId] = useState('');
    const [rows, setRows] = useState<EntryRow[]>(
        (keyTests.length ? keyTests : tests.slice(0, 5)).map((x) => ({
            lab_test_id: x.id,
            value: '',
            unit: x.unit,
        })),
    );
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const update = (i: number, patch: Partial<EntryRow>) =>
        setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    const biology = files.filter(
        (f) => f.category === 'biologie' || f.category === 'compte_rendu',
    );

    const submit = () => {
        const values = rows
            .filter((r) => r.value.trim() !== '')
            .map((r) => ({ ...r, value: Number(r.value.replace(',', '.')) }));
        setBusy(true);
        router.post(
            `/patients/${patientId}/analyses`,
            {
                sampled_on: sampledOn,
                patient_file_id: fileId ? Number(fileId) : null,
                values,
            } as never,
            {
                preserveScroll: true,
                onSuccess: onClose,
                onError: (e) => setErrors(e as Record<string, string>),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{t('Saisir des résultats')}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                        label={t('Date du prélèvement')}
                        error={errors.sampled_on}
                    >
                        <Input
                            type="date"
                            max={today()}
                            value={sampledOn}
                            onChange={(e) => setSampledOn(e.target.value)}
                        />
                    </Field>
                    <Field
                        label={t('Compte rendu scanné')}
                        error={errors.patient_file_id}
                    >
                        <NativeSelect
                            value={fileId}
                            onChange={(e) => setFileId(e.target.value)}
                        >
                            <option value="">{t('Aucun')}</option>
                            {biology.map((f) => (
                                <option key={f.id} value={f.id}>
                                    {f.title} (
                                    {formatDate(f.document_date, 'UTC')})
                                </option>
                            ))}
                        </NativeSelect>
                    </Field>
                </div>
                <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
                    {rows.map((r, i) => {
                        const test = tests.find((x) => x.id === r.lab_test_id)!;

                        return (
                            <div
                                key={i}
                                className="grid grid-cols-[minmax(0,1fr)_110px_110px] items-start gap-2"
                            >
                                <NativeSelect
                                    value={r.lab_test_id}
                                    onChange={(e) => {
                                        const nt = tests.find(
                                            (x) =>
                                                x.id === Number(e.target.value),
                                        )!;
                                        update(i, {
                                            lab_test_id: nt.id,
                                            unit: nt.unit,
                                        });
                                    }}
                                >
                                    {tests.map((x) => (
                                        <option key={x.id} value={x.id}>
                                            {testName(x, locale)}
                                        </option>
                                    ))}
                                </NativeSelect>
                                <div>
                                    <Input
                                        inputMode="decimal"
                                        value={r.value}
                                        onChange={(e) =>
                                            update(i, { value: e.target.value })
                                        }
                                        placeholder={
                                            test.range
                                                ? `${test.range.low ?? ''}–${test.range.high ?? ''}`
                                                : ''
                                        }
                                    />
                                    {(errors[`values.${i}.value`] ||
                                        errors[`values.${i}.lab_test_id`]) && (
                                        <p className="text-xs text-destructive">
                                            {errors[`values.${i}.value`] ??
                                                errors[
                                                    `values.${i}.lab_test_id`
                                                ]}
                                        </p>
                                    )}
                                </div>
                                <div>
                                    <NativeSelect
                                        value={r.unit}
                                        onChange={(e) =>
                                            update(i, { unit: e.target.value })
                                        }
                                    >
                                        {test.units.map((u) => (
                                            <option key={u} value={u}>
                                                {u}
                                            </option>
                                        ))}
                                    </NativeSelect>
                                    {errors[`values.${i}.unit`] && (
                                        <p className="text-xs text-destructive">
                                            {errors[`values.${i}.unit`]}
                                        </p>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                    <button
                        type="button"
                        className="self-start text-sm text-primary underline"
                        onClick={() =>
                            setRows([
                                ...rows,
                                {
                                    lab_test_id: tests[0].id,
                                    value: '',
                                    unit: tests[0].unit,
                                },
                            ])
                        }
                    >
                        {t('Ajouter une ligne')}
                    </button>
                </div>
                {errors.values && (
                    <p className="text-sm text-destructive">{errors.values}</p>
                )}
                <p className="text-xs text-muted-foreground">
                    {t('Les lignes sans valeur sont ignorées.')}
                </p>
                <Button
                    onClick={submit}
                    disabled={busy || rows.every((r) => r.value.trim() === '')}
                >
                    {t('Enregistrer')}
                </Button>
            </DialogContent>
        </Dialog>
    );
}

function CorrectDialog({
    result,
    test,
    onClose,
}: {
    result: LabResultRow;
    test: LabTestRow;
    onClose: () => void;
}) {
    const t = useT();
    const [form, setForm] = useState({
        value: String(result.value),
        unit: result.unit,
        sampled_on: result.sampled_on,
        reason: '',
    });
    const [errors, setErrors] = useState<Record<string, string>>({});

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t('Corriger un résultat')} · {test.name}
                    </DialogTitle>
                </DialogHeader>
                <div className="grid grid-cols-2 gap-2">
                    <Field label={t('Valeur')} error={errors.value}>
                        <Input
                            inputMode="decimal"
                            value={form.value}
                            onChange={(e) =>
                                setForm({ ...form, value: e.target.value })
                            }
                        />
                    </Field>
                    <Field label={t('Unité')} error={errors.unit}>
                        <NativeSelect
                            value={form.unit}
                            onChange={(e) =>
                                setForm({ ...form, unit: e.target.value })
                            }
                        >
                            {test.units.map((u) => (
                                <option key={u} value={u}>
                                    {u}
                                </option>
                            ))}
                        </NativeSelect>
                    </Field>
                </div>
                <Field
                    label={t('Date du prélèvement')}
                    error={errors.sampled_on}
                >
                    <Input
                        type="date"
                        max={today()}
                        value={form.sampled_on}
                        onChange={(e) =>
                            setForm({ ...form, sampled_on: e.target.value })
                        }
                    />
                </Field>
                <Field
                    label={t('Motif de la correction')}
                    error={errors.reason}
                    required
                >
                    <Input
                        value={form.reason}
                        onChange={(e) =>
                            setForm({ ...form, reason: e.target.value })
                        }
                    />
                </Field>
                {result.history.length > 0 && (
                    <div className="text-xs text-muted-foreground">
                        <div className="font-medium">
                            {t('Valeurs précédentes')}
                        </div>
                        <ul>
                            {result.history.map((h, i) => (
                                <li key={i}>
                                    {h.value} {h.unit} ·{' '}
                                    {formatDate(h.sampled_on, 'UTC')} · {h.by} ·{' '}
                                    {h.reason}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
                <Button
                    onClick={() =>
                        router.put(
                            `/analyses/${result.id}`,
                            {
                                ...form,
                                value: Number(form.value.replace(',', '.')),
                            } as never,
                            {
                                preserveScroll: true,
                                onSuccess: onClose,
                                onError: (e) =>
                                    setErrors(e as Record<string, string>),
                            },
                        )
                    }
                >
                    {t('Enregistrer la correction')}
                </Button>
            </DialogContent>
        </Dialog>
    );
}

function TargetDialog({
    patientId,
    test,
    onClose,
}: {
    patientId: number;
    test: LabTestRow;
    onClose: () => void;
}) {
    const t = useT();
    const [low, setLow] = useState(
        test.target?.low != null ? String(test.target.low) : '',
    );
    const [high, setHigh] = useState(
        test.target?.high != null ? String(test.target.high) : '',
    );
    const [errors, setErrors] = useState<Record<string, string>>({});
    const num = (s: string) =>
        s.trim() === '' ? null : Number(s.replace(',', '.'));

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t('Objectif pour ce patient')} · {test.name}
                    </DialogTitle>
                </DialogHeader>
                <p className="text-sm text-muted-foreground">
                    {t(
                        'En :unit. Laissez les deux champs vides pour retirer l’objectif.',
                        { unit: test.unit },
                    )}
                </p>
                <div className="grid grid-cols-2 gap-2">
                    <Field label={t('Minimum')} error={errors.low}>
                        <Input
                            inputMode="decimal"
                            value={low}
                            onChange={(e) => setLow(e.target.value)}
                        />
                    </Field>
                    <Field label={t('Maximum')} error={errors.high}>
                        <Input
                            inputMode="decimal"
                            value={high}
                            onChange={(e) => setHigh(e.target.value)}
                        />
                    </Field>
                </div>
                <Button
                    onClick={() =>
                        router.post(
                            `/patients/${patientId}/objectifs`,
                            {
                                lab_test_id: test.id,
                                low: num(low),
                                high: num(high),
                            } as never,
                            {
                                preserveScroll: true,
                                onSuccess: onClose,
                                onError: (e) =>
                                    setErrors(e as Record<string, string>),
                            },
                        )
                    }
                >
                    {t('Enregistrer')}
                </Button>
            </DialogContent>
        </Dialog>
    );
}
