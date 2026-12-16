import { useEffect, useState } from 'react';
import { Field, NativeSelect } from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { HttpError, postJson } from '@/lib/http';
import { COVERAGE_LABELS, useT } from '@/lib/i18n';
import type { PatientSummary } from '@/types/gesdoc';

type Form = {
    last_name: string;
    first_name: string;
    sex: 'M' | 'F';
    birth_date: string;
    phone: string;
    cin: string;
    coverage_type: string;
    guardian_name: string;
    guardian_phone: string;
    consent_data: boolean;
};

/** AG-02 / DP-01 / DP-02: create a patient on the fly, with duplicate warning. */
export function QuickPatientDialog({
    open,
    onOpenChange,
    initialTerm,
    onCreated,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    initialTerm?: string;
    onCreated: (p: PatientSummary) => void;
}) {
    const t = useT();
    const empty: Form = {
        last_name: '',
        first_name: '',
        sex: 'F',
        birth_date: '',
        phone: '',
        cin: '',
        coverage_type: 'none',
        guardian_name: '',
        guardian_phone: '',
        consent_data: true,
    };
    const [form, setForm] = useState<Form>(empty);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [duplicates, setDuplicates] = useState<PatientSummary[]>([]);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            const term = (initialTerm ?? '').trim();
            const isPhone = /^[+\d\s]{6,}$/.test(term);
            const [last, ...rest] = term.split(/\s+/);
            setForm({
                ...empty,
                ...(isPhone
                    ? { phone: term }
                    : { last_name: last ?? '', first_name: rest.join(' ') }),
            });
            setErrors({});
            setDuplicates([]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, initialTerm]);

    const set = <K extends keyof Form>(k: K, v: Form[K]) =>
        setForm((f) => ({ ...f, [k]: v }));
    const age = form.birth_date
        ? Math.floor(
              (Date.now() - new Date(form.birth_date).getTime()) / 31557600000,
          )
        : null;
    const minor = age !== null && age < 18;

    const checkDuplicates = async () => {
        if (!form.phone && !form.cin && !(form.last_name && form.first_name)) {
            return;
        }
        setDuplicates(
            await postJson<PatientSummary[]>('/patients/duplicates', form),
        );
    };

    const submit = async (force = false) => {
        setBusy(true);
        setErrors({});
        try {
            if (!force) {
                const dups = await postJson<PatientSummary[]>(
                    '/patients/duplicates',
                    form,
                );
                if (dups.length) {
                    setDuplicates(dups);

                    return;
                }
            }
            const res = await postJson<{ patient: PatientSummary }>(
                '/patients',
                form,
            );
            onCreated(res.patient);
            onOpenChange(false);
        } catch (e) {
            if (e instanceof HttpError && e.data.errors) {
                setErrors(
                    Object.fromEntries(
                        Object.entries(e.data.errors).map(([k, v]) => [
                            k,
                            v[0],
                        ]),
                    ),
                );
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{t('Nouveau patient')}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t('Nom')} error={errors.last_name} required>
                        <Input
                            value={form.last_name}
                            onChange={(e) => set('last_name', e.target.value)}
                            onBlur={checkDuplicates}
                            autoFocus
                        />
                    </Field>
                    <Field
                        label={t('Prénom')}
                        error={errors.first_name}
                        required
                    >
                        <Input
                            value={form.first_name}
                            onChange={(e) => set('first_name', e.target.value)}
                            onBlur={checkDuplicates}
                        />
                    </Field>
                    <Field label={t('Sexe')} error={errors.sex} required>
                        <NativeSelect
                            value={form.sex}
                            onChange={(e) =>
                                set('sex', e.target.value as 'M' | 'F')
                            }
                        >
                            <option value="F">{t('Femme')}</option>
                            <option value="M">{t('Homme')}</option>
                        </NativeSelect>
                    </Field>
                    <Field
                        label={t('Date de naissance')}
                        error={errors.birth_date}
                    >
                        <Input
                            type="date"
                            value={form.birth_date}
                            onChange={(e) => set('birth_date', e.target.value)}
                            onBlur={checkDuplicates}
                        />
                    </Field>
                    <Field label={t('Téléphone')} error={errors.phone}>
                        <Input
                            value={form.phone}
                            onChange={(e) => set('phone', e.target.value)}
                            onBlur={checkDuplicates}
                            placeholder="06 12 34 56 78"
                            dir="ltr"
                        />
                    </Field>
                    <Field label={t('CIN')} error={errors.cin}>
                        <Input
                            value={form.cin}
                            onChange={(e) => set('cin', e.target.value)}
                            onBlur={checkDuplicates}
                            dir="ltr"
                        />
                    </Field>
                    <Field label={t('Couverture')} error={errors.coverage_type}>
                        <NativeSelect
                            value={form.coverage_type}
                            onChange={(e) =>
                                set('coverage_type', e.target.value)
                            }
                        >
                            {Object.entries(COVERAGE_LABELS).map(([k, v]) => (
                                <option key={k} value={k}>
                                    {t(v)}
                                </option>
                            ))}
                        </NativeSelect>
                    </Field>
                    <label className="flex items-center gap-2 self-end pb-2 text-sm">
                        <input
                            type="checkbox"
                            checked={form.consent_data}
                            onChange={(e) =>
                                set('consent_data', e.target.checked)
                            }
                        />
                        {t('Patient informé, consentement données (loi 09-08)')}
                    </label>
                    {minor && (
                        <>
                            <Field
                                label={t('Tuteur légal')}
                                error={errors.guardian_name}
                                required
                            >
                                <Input
                                    value={form.guardian_name}
                                    onChange={(e) =>
                                        set('guardian_name', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                label={t('Téléphone du tuteur')}
                                error={errors.guardian_phone}
                                required
                            >
                                <Input
                                    value={form.guardian_phone}
                                    onChange={(e) =>
                                        set('guardian_phone', e.target.value)
                                    }
                                    dir="ltr"
                                />
                            </Field>
                        </>
                    )}
                </div>
                {duplicates.length > 0 && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                        <p className="mb-2 font-medium">
                            {t(
                                'Doublon probable : ce patient existe peut-être déjà.',
                            )}
                        </p>
                        <ul className="space-y-1">
                            {duplicates.map((d) => (
                                <li
                                    key={d.id}
                                    className="flex items-center justify-between gap-2"
                                >
                                    <span>
                                        {d.full_name} · {d.file_number} ·{' '}
                                        {d.phone ?? '—'}{' '}
                                        {d.birth_date
                                            ? `· ${d.birth_date}`
                                            : ''}
                                    </span>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                            onCreated(d);
                                            onOpenChange(false);
                                        }}
                                    >
                                        {t('Utiliser')}
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        {t('Annuler')}
                    </Button>
                    {duplicates.length > 0 ? (
                        <Button disabled={busy} onClick={() => submit(true)}>
                            {t('Créer quand même')}
                        </Button>
                    ) : (
                        <Button disabled={busy} onClick={() => submit(false)}>
                            {t('Créer le patient')}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
