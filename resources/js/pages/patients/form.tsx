import { Head, Link, useForm } from '@inertiajs/react';
import { AlertTriangle } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
    Field,
    NativeSelect,
    PageHeader,
    Panel,
    Textarea,
} from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { postJson } from '@/lib/http';
import { COVERAGE_LABELS, useT } from '@/lib/i18n';
import type { PatientSummary } from '@/types/gesdoc';

type PatientData = Record<string, string | null> & {
    id?: number;
    consent_data_at?: string | null;
    consent_reminders_at?: string | null;
};

type Organism = {
    id: number;
    code: string;
    name: string;
    name_ar: string | null;
    kind: string;
};

type Props = {
    patient: PatientData | null;
    prefill: Record<string, string>;
    organisms: Organism[];
};

const KIND_OF: Record<string, string> = {
    amo_cnss: 'amo',
    cnops: 'amo',
    mutuelle: 'mutuelle',
    assurance: 'assurance',
};

const FIELDS = [
    'last_name',
    'first_name',
    'last_name_ar',
    'first_name_ar',
    'sex',
    'birth_date',
    'cin',
    'passport',
    'phone',
    'email',
    'address',
    'city',
    'profession',
    'emergency_contact_name',
    'emergency_contact_phone',
    'guardian_name',
    'guardian_relation',
    'guardian_phone',
    'coverage_type',
    'coverage_organism',
    'coverage_number',
    'insurance_organism_id',
    'admin_notes',
    'reminder_channel',
    'preferred_language',
] as const;

function age(birth: string): number | null {
    if (!birth) {
        return null;
    }
    const b = new Date(birth);
    const now = new Date();
    let a = now.getFullYear() - b.getFullYear();
    if (
        now.getMonth() < b.getMonth() ||
        (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())
    ) {
        a--;
    }

    return a;
}

export default function PatientForm({ patient, prefill, organisms }: Props) {
    const t = useT();
    const initial = Object.fromEntries(
        FIELDS.map((f) => [
            f,
            patient?.[f] != null ? String(patient[f]) : (prefill[f] ?? ''),
        ]),
    ) as Record<(typeof FIELDS)[number], string>;
    if (!initial.sex) {
        initial.sex = 'F';
    }
    if (!initial.reminder_channel) {
        initial.reminder_channel = 'sms';
    }
    if (!initial.preferred_language) {
        initial.preferred_language = 'fr';
    }
    if (!initial.coverage_type) {
        initial.coverage_type = 'none';
    }
    if (initial.birth_date) {
        initial.birth_date = initial.birth_date.slice(0, 10);
    }
    const form = useForm({
        ...initial,
        consent_data: patient ? Boolean(patient.consent_data_at) : true,
        consent_reminders: patient
            ? Boolean(patient.consent_reminders_at)
            : false,
    });
    const { data, setData, errors, processing } = form;
    const [duplicates, setDuplicates] = useState<PatientSummary[]>([]);
    const minor = (age(data.birth_date) ?? 99) < 18;

    // RG-DP-02: warn about possible duplicates while typing.
    useEffect(() => {
        const id = window.setTimeout(async () => {
            if (
                !(data.last_name && data.first_name) &&
                !data.phone &&
                !data.cin
            ) {
                setDuplicates([]);

                return;
            }
            try {
                setDuplicates(
                    await postJson<PatientSummary[]>('/patients/duplicates', {
                        last_name: data.last_name,
                        first_name: data.first_name,
                        birth_date: data.birth_date || null,
                        phone: data.phone || null,
                        cin: data.cin || null,
                        ignore_id: patient?.id ?? null,
                    }),
                );
            } catch {
                setDuplicates([]);
            }
        }, 500);

        return () => window.clearTimeout(id);
    }, [
        data.last_name,
        data.first_name,
        data.birth_date,
        data.phone,
        data.cin,
        patient?.id,
    ]);

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (patient?.id) {
            form.put(`/patients/${patient.id}`);
        } else {
            form.post('/patients');
        }
    };

    const text = (
        name: (typeof FIELDS)[number],
        label: string,
        props: React.InputHTMLAttributes<HTMLInputElement> = {},
        required = false,
    ) => (
        <Field label={t(label)} error={errors[name]} required={required}>
            <Input
                value={data[name]}
                onChange={(e) => setData(name, e.target.value)}
                aria-invalid={!!errors[name]}
                {...props}
            />
        </Field>
    );

    const title = patient ? t('Modifier le dossier') : t('Nouveau patient');

    return (
        <>
            <Head title={title} />
            <form onSubmit={submit} className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={title}
                    subtitle={
                        patient
                            ? `${t('Dossier')} ${patient.file_number}`
                            : undefined
                    }
                    actions={
                        <>
                            <Button variant="outline" asChild>
                                <Link
                                    href={
                                        patient?.id
                                            ? `/patients/${patient.id}`
                                            : '/patients'
                                    }
                                >
                                    {t('Annuler')}
                                </Link>
                            </Button>
                            <Button type="submit" disabled={processing}>
                                {t('Enregistrer')}
                            </Button>
                        </>
                    }
                />
                {duplicates.length > 0 && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                        <div className="flex items-center gap-2 font-medium">
                            <AlertTriangle className="size-4" />{' '}
                            {t('Patient(s) similaire(s) déjà enregistré(s) :')}
                        </div>
                        <ul className="mt-1 list-disc ps-6">
                            {duplicates.map((d) => (
                                <li key={d.id}>
                                    <Link
                                        className="underline"
                                        href={`/patients/${d.id}`}
                                    >
                                        {d.full_name}
                                    </Link>{' '}
                                    · {d.file_number} · {d.birth_date ?? '—'} ·{' '}
                                    <span dir="ltr">{d.phone ?? '—'}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
                <div className="grid gap-4 lg:grid-cols-2">
                    <Panel title={t('Identité')}>
                        <div className="grid gap-3 sm:grid-cols-2">
                            {text(
                                'last_name',
                                'Nom',
                                { autoFocus: true },
                                true,
                            )}
                            {text('first_name', 'Prénom', {}, true)}
                            {text('last_name_ar', 'Nom (arabe)', {
                                dir: 'rtl',
                            })}
                            {text('first_name_ar', 'Prénom (arabe)', {
                                dir: 'rtl',
                            })}
                            <Field
                                label={t('Sexe')}
                                required
                                error={errors.sex}
                            >
                                <NativeSelect
                                    value={data.sex}
                                    onChange={(e) =>
                                        setData('sex', e.target.value)
                                    }
                                >
                                    <option value="F">{t('Féminin')}</option>
                                    <option value="M">{t('Masculin')}</option>
                                </NativeSelect>
                            </Field>
                            <Field
                                label={t('Date de naissance')}
                                error={errors.birth_date}
                                hint={
                                    data.birth_date
                                        ? t(':n ans', {
                                              n: age(data.birth_date) ?? 0,
                                          })
                                        : undefined
                                }
                            >
                                <Input
                                    type="date"
                                    value={data.birth_date}
                                    onChange={(e) =>
                                        setData('birth_date', e.target.value)
                                    }
                                />
                            </Field>
                            {text('cin', 'CIN')}
                            {text('passport', 'Passeport')}
                            {text('profession', 'Profession')}
                        </div>
                    </Panel>
                    <Panel title={t('Coordonnées')}>
                        <div className="grid gap-3 sm:grid-cols-2">
                            {text('phone', 'Téléphone', {
                                type: 'tel',
                                dir: 'ltr',
                                placeholder: '06 12 34 56 78',
                            })}
                            {text('email', 'E-mail', {
                                type: 'email',
                                dir: 'ltr',
                            })}
                            {text('address', 'Adresse')}
                            {text('city', 'Ville')}
                            {text(
                                'emergency_contact_name',
                                'Personne à prévenir',
                            )}
                            {text(
                                'emergency_contact_phone',
                                'Téléphone à prévenir',
                                { type: 'tel', dir: 'ltr' },
                            )}
                        </div>
                    </Panel>
                    {minor && (
                        <Panel title={t('Tuteur légal (patient mineur)')}>
                            <div className="grid gap-3 sm:grid-cols-3">
                                {text(
                                    'guardian_name',
                                    'Nom du tuteur',
                                    {},
                                    true,
                                )}
                                {text(
                                    'guardian_relation',
                                    'Lien (père, mère...)',
                                )}
                                {text(
                                    'guardian_phone',
                                    'Téléphone du tuteur',
                                    { type: 'tel', dir: 'ltr' },
                                    true,
                                )}
                            </div>
                        </Panel>
                    )}
                    <Panel title={t('Couverture')}>
                        <div className="grid gap-3 sm:grid-cols-3">
                            <Field
                                label={t('Type')}
                                error={errors.coverage_type}
                            >
                                <NativeSelect
                                    value={data.coverage_type}
                                    onChange={(e) => {
                                        const v = e.target.value;
                                        setData((d) => ({
                                            ...d,
                                            coverage_type: v,
                                            insurance_organism_id: '',
                                        }));
                                    }}
                                >
                                    {Object.entries(COVERAGE_LABELS).map(
                                        ([k, v]) => (
                                            <option key={k} value={k}>
                                                {t(v)}
                                            </option>
                                        ),
                                    )}
                                </NativeSelect>
                            </Field>
                            {data.coverage_type !== 'none' && (
                                <Field
                                    label={t('Organisme')}
                                    error={errors.insurance_organism_id}
                                >
                                    <NativeSelect
                                        value={data.insurance_organism_id}
                                        onChange={(e) =>
                                            setData(
                                                'insurance_organism_id',
                                                e.target.value,
                                            )
                                        }
                                    >
                                        <option value="">{t('Choisir')}</option>
                                        {organisms
                                            .filter(
                                                (o) =>
                                                    o.kind ===
                                                    KIND_OF[data.coverage_type],
                                            )
                                            .map((o) => (
                                                <option key={o.id} value={o.id}>
                                                    {o.name}
                                                </option>
                                            ))}
                                    </NativeSelect>
                                </Field>
                            )}
                            {data.coverage_type !== 'none' &&
                                text('coverage_number', "N° d'immatriculation")}
                            {(data.coverage_type === 'mutuelle' ||
                                data.coverage_type === 'assurance') &&
                                text(
                                    'coverage_organism',
                                    'Nom de la mutuelle ou assurance',
                                )}
                        </div>
                    </Panel>
                    <Panel title={t('Consentements et notes')}>
                        <div className="grid gap-3">
                            <label className="flex items-start gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    className="mt-1"
                                    checked={data.consent_data}
                                    onChange={(e) =>
                                        setData(
                                            'consent_data',
                                            e.target.checked,
                                        )
                                    }
                                />
                                <span>
                                    {t(
                                        "Le patient a été informé du traitement de ses données (loi 09-08) et l'accepte.",
                                    )}
                                </span>
                            </label>
                            <label className="flex items-start gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    className="mt-1"
                                    checked={data.consent_reminders}
                                    onChange={(e) =>
                                        setData(
                                            'consent_reminders',
                                            e.target.checked,
                                        )
                                    }
                                />
                                <span>
                                    {t(
                                        'Le patient accepte de recevoir des rappels de rendez-vous.',
                                    )}
                                </span>
                            </label>
                            {data.consent_reminders && (
                                <div className="grid grid-cols-2 gap-3">
                                    <Field
                                        label={t('Rappels par')}
                                        error={errors.reminder_channel}
                                    >
                                        <NativeSelect
                                            value={data.reminder_channel}
                                            onChange={(e) =>
                                                setData(
                                                    'reminder_channel',
                                                    e.target.value,
                                                )
                                            }
                                        >
                                            <option value="sms">SMS</option>
                                            <option value="whatsapp">
                                                WhatsApp
                                            </option>
                                            <option value="email">
                                                {t('E-mail')}
                                            </option>
                                        </NativeSelect>
                                    </Field>
                                    <Field
                                        label={t('Langue des messages')}
                                        error={errors.preferred_language}
                                    >
                                        <NativeSelect
                                            value={data.preferred_language}
                                            onChange={(e) =>
                                                setData(
                                                    'preferred_language',
                                                    e.target.value,
                                                )
                                            }
                                        >
                                            <option value="fr">Français</option>
                                            <option value="ar">العربية</option>
                                        </NativeSelect>
                                    </Field>
                                </div>
                            )}
                            <Field
                                label={t('Notes administratives')}
                                error={errors.admin_notes}
                            >
                                <Textarea
                                    rows={3}
                                    value={data.admin_notes}
                                    onChange={(e) =>
                                        setData('admin_notes', e.target.value)
                                    }
                                />
                            </Field>
                        </div>
                    </Panel>
                </div>
            </form>
        </>
    );
}

PatientForm.layout = {
    breadcrumbs: [
        { title: 'Patients', href: '/patients' },
        { title: 'Dossier', href: '#' },
    ],
};
