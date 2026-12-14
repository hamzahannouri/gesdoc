import { Head, Link, router, useForm } from '@inertiajs/react';
import { BellRing } from 'lucide-react';
import { useState } from 'react';
import {
    Empty,
    Field,
    NativeSelect,
    PageHeader,
    Panel,
    StatusPill,
    Textarea,
} from '@/components/gesdoc/fields';
import { PatientPicker } from '@/components/gesdoc/patient-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useT } from '@/lib/i18n';
import type { Paginated, PatientSummary } from '@/types/gesdoc';

type Item = {
    id: number;
    patient: { id: number; full_name: string; file_number: string };
    organism: string | null;
    doctor: string | null;
    subject: string;
    requested_on: string;
    status: string;
    decided_on: string | null;
    reference: string | null;
    last_follow_up_on: string | null;
    notes: string | null;
    needs_follow_up: boolean;
};

type Props = {
    items: Paginated<Item>;
    status: string;
    followUpDays: number;
    counts: Record<string, number>;
    organisms: { id: number; name: string }[];
    doctors: { id: number; name: string }[];
};

const STATUS_LABELS: Record<string, string> = {
    pending: 'En attente',
    approved: 'Accordé',
    rejected: 'Refusé',
    cancelled: 'Annulé',
};

const formatDate = (d: string) => d.split('-').reverse().join('/');

const today = () => new Date().toLocaleDateString('en-CA');

export default function PriorAuthorizations({
    items,
    status,
    followUpDays,
    counts,
    organisms,
    doctors,
}: Props) {
    const t = useT();
    const [patient, setPatient] = useState<PatientSummary | null>(null);
    const form = useForm({
        patient_id: '' as string | number,
        insurance_organism_id: '',
        doctor_id: '',
        subject: '',
        requested_on: today(),
        reference: '',
        notes: '',
    });

    const submit = () => {
        form.transform((d) => ({
            ...d,
            patient_id: patient?.id ?? '',
            insurance_organism_id: d.insurance_organism_id || null,
            doctor_id: d.doctor_id || null,
        }));
        form.post('/accords-prealables', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setPatient(null);
            },
        });
    };

    const act = (i: Item, action: string) => {
        let extra: Record<string, string | null> = {};
        if (action === 'approved') {
            const reference = window.prompt(
                t('Référence de l’accord (facultatif) :'),
                i.reference ?? '',
            );
            if (reference === null) {
                return;
            }
            extra = { reference: reference || null };
        }
        if (action === 'rejected' || action === 'cancelled') {
            const notes = window.prompt(t('Motif (facultatif) :'), '');
            if (notes === null) {
                return;
            }
            extra = { notes: notes || null };
        }
        router.post(
            `/accords-prealables/${i.id}`,
            { action, date: today(), ...extra } as never,
            { preserveScroll: true },
        );
    };

    const tabs = ['pending', 'approved', 'rejected', 'all'];

    return (
        <>
            <Head title={t('Accords préalables')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Accords préalables')}
                    subtitle={t(
                        'Une demande en attente sans nouvelles depuis :d jours est à relancer.',
                        { d: String(followUpDays) },
                    )}
                />
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
                    <Panel>
                        <div className="mb-3 flex flex-wrap gap-1 border-b">
                            {tabs.map((s) => (
                                <Link
                                    key={s}
                                    href={`/accords-prealables?statut=${s}`}
                                    preserveState
                                    className={`-mb-px border-b-2 px-3 py-2 text-sm ${status === s ? 'border-primary font-medium' : 'border-transparent text-muted-foreground'}`}
                                >
                                    {s === 'all'
                                        ? t('Toutes')
                                        : t(STATUS_LABELS[s])}
                                    {s !== 'all' && counts[s]
                                        ? ` (${counts[s]})`
                                        : ''}
                                </Link>
                            ))}
                        </div>
                        {items.data.length === 0 ? (
                            <Empty>{t('Aucune demande.')}</Empty>
                        ) : (
                            <ul className="divide-y text-sm">
                                {items.data.map((i) => (
                                    <li
                                        key={i.id}
                                        className="flex flex-wrap items-start gap-3 py-2"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="font-medium">
                                                <Link
                                                    className="hover:underline"
                                                    href={`/patients/${i.patient.id}`}
                                                >
                                                    {i.patient.full_name}
                                                </Link>{' '}
                                                · {i.subject}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {[
                                                    i.organism,
                                                    i.doctor,
                                                    `${t('demandé le')} ${formatDate(i.requested_on)}`,
                                                    i.last_follow_up_on &&
                                                        `${t('relancé le')} ${formatDate(i.last_follow_up_on)}`,
                                                    i.decided_on &&
                                                        `${t('décision le')} ${formatDate(i.decided_on)}`,
                                                    i.reference &&
                                                        `${t('réf.')} ${i.reference}`,
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </div>
                                            {i.notes && (
                                                <div className="text-xs text-muted-foreground">
                                                    {i.notes}
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            {i.needs_follow_up && (
                                                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                                                    <BellRing className="size-3.5" />
                                                    {t('À relancer')}
                                                </span>
                                            )}
                                            <StatusPill
                                                status={i.status}
                                                label={t(
                                                    STATUS_LABELS[i.status] ??
                                                        i.status,
                                                )}
                                            />
                                            {i.status === 'pending' ? (
                                                <>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            act(i, 'follow_up')
                                                        }
                                                    >
                                                        {t('Relancé')}
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            act(i, 'approved')
                                                        }
                                                    >
                                                        {t('Accordé')}
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            act(i, 'rejected')
                                                        }
                                                    >
                                                        {t('Refusé')}
                                                    </Button>
                                                    <button
                                                        type="button"
                                                        className="text-xs text-muted-foreground underline"
                                                        onClick={() =>
                                                            act(i, 'cancelled')
                                                        }
                                                    >
                                                        {t('Annuler')}
                                                    </button>
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="text-xs text-primary underline"
                                                    onClick={() =>
                                                        act(i, 'reopen')
                                                    }
                                                >
                                                    {t('Remettre en attente')}
                                                </button>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>

                    <Panel title={t('Nouvelle demande')}>
                        <div className="grid gap-3">
                            <Field
                                label={t('Patient')}
                                error={form.errors.patient_id}
                                required
                            >
                                <PatientPicker
                                    value={patient}
                                    onChange={setPatient}
                                />
                            </Field>
                            <Field
                                label={t('Objet de la demande')}
                                error={form.errors.subject}
                                required
                            >
                                <Input
                                    value={form.data.subject}
                                    placeholder={t(
                                        'Ex. IRM du genou, kinésithérapie 15 séances',
                                    )}
                                    onChange={(e) =>
                                        form.setData('subject', e.target.value)
                                    }
                                />
                            </Field>
                            <div className="grid grid-cols-2 gap-3">
                                <Field label={t('Organisme')}>
                                    <NativeSelect
                                        value={form.data.insurance_organism_id}
                                        onChange={(e) =>
                                            form.setData(
                                                'insurance_organism_id',
                                                e.target.value,
                                            )
                                        }
                                    >
                                        <option value="">
                                            {t('Celui du patient')}
                                        </option>
                                        {organisms.map((o) => (
                                            <option key={o.id} value={o.id}>
                                                {o.name}
                                            </option>
                                        ))}
                                    </NativeSelect>
                                </Field>
                                <Field label={t('Médecin')}>
                                    <NativeSelect
                                        value={form.data.doctor_id}
                                        onChange={(e) =>
                                            form.setData(
                                                'doctor_id',
                                                e.target.value,
                                            )
                                        }
                                    >
                                        <option value="">—</option>
                                        {doctors.map((d) => (
                                            <option key={d.id} value={d.id}>
                                                {d.name}
                                            </option>
                                        ))}
                                    </NativeSelect>
                                </Field>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <Field
                                    label={t('Date de la demande')}
                                    error={form.errors.requested_on}
                                    required
                                >
                                    <Input
                                        type="date"
                                        value={form.data.requested_on}
                                        onChange={(e) =>
                                            form.setData(
                                                'requested_on',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field label={t('Référence')}>
                                    <Input
                                        value={form.data.reference}
                                        onChange={(e) =>
                                            form.setData(
                                                'reference',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                            </div>
                            <Field label={t('Notes')}>
                                <Textarea
                                    rows={2}
                                    value={form.data.notes}
                                    onChange={(e) =>
                                        form.setData('notes', e.target.value)
                                    }
                                />
                            </Field>
                            <Button
                                onClick={submit}
                                disabled={
                                    !patient ||
                                    !form.data.subject ||
                                    form.processing
                                }
                            >
                                {t('Enregistrer la demande')}
                            </Button>
                        </div>
                    </Panel>
                </div>
            </div>
        </>
    );
}

PriorAuthorizations.layout = {
    breadcrumbs: [{ title: 'Accords préalables', href: '/accords-prealables' }],
};
