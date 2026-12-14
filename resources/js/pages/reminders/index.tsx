import { Head, Link, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import {
    Empty,
    Field,
    NativeSelect,
    PageHeader,
    Panel,
    StatusPill,
} from '@/components/gesdoc/fields';
import { PatientPicker } from '@/components/gesdoc/patient-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDateTime, useTimezone } from '@/lib/format';
import { useT } from '@/lib/i18n';
import type { Paginated, PatientSummary } from '@/types/gesdoc';

type PatientRef = { id: number; full_name: string; file_number: string };

type Message = {
    id: number;
    patient: PatientRef;
    kind: string;
    channel: string;
    recipient: string;
    status: string;
    error: string | null;
    credits: number;
    appointment_at: string | null;
    created_at: string;
};

type FollowUp = {
    id: number;
    patient: PatientRef;
    doctor: string | null;
    due_on: string;
    subject: string;
    status: string;
    consent: boolean;
};

type Props = {
    status: string;
    messages: Paginated<Message>;
    counts: Record<string, number>;
    followUps: FollowUp[];
    smsCredits: number;
    enabled: boolean;
    canWrite: boolean;
    doctors: { id: number; name: string }[];
};

const KIND_LABELS: Record<string, string> = {
    day_before: 'La veille',
    two_hours: '2 heures avant',
    follow_up: 'Rappel de suivi',
};
const STATUS_LABELS: Record<string, string> = {
    queued: 'En attente',
    sent: 'Envoyé',
    delivered: 'Délivré',
    failed: 'Échec',
    pending: 'Programmé',
};
const CHANNEL_LABELS: Record<string, string> = {
    sms: 'SMS',
    whatsapp: 'WhatsApp',
    email: 'E-mail',
};

const formatDate = (d: string) => d.split('-').reverse().join('/');

export default function Reminders({
    status,
    messages,
    counts,
    followUps,
    smsCredits,
    enabled,
    canWrite,
    doctors,
}: Props) {
    const t = useT();
    const tz = useTimezone();
    const [patient, setPatient] = useState<PatientSummary | null>(null);
    const form = useForm({
        patient_id: '' as string | number,
        due_on: '',
        subject: '',
        doctor_id: '',
    });

    const submit = () => {
        form.transform((d) => ({
            ...d,
            patient_id: patient?.id ?? '',
            doctor_id: d.doctor_id || null,
        }));
        form.post('/rappels/suivi', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setPatient(null);
            },
        });
    };

    return (
        <>
            <Head title={t('Rappels')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Rappels')}
                    subtitle={
                        enabled
                            ? t('Crédits SMS restants : :n', {
                                  n: String(smsCredits),
                              })
                            : t(
                                  'Les rappels automatiques sont désactivés dans les paramètres.',
                              )
                    }
                />
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
                    <Panel title={t('Historique des envois')}>
                        <div className="mb-3 flex flex-wrap gap-1 border-b">
                            {['all', 'sent', 'delivered', 'failed'].map((s) => (
                                <Link
                                    key={s}
                                    href={`/rappels?statut=${s}`}
                                    preserveState
                                    className={`-mb-px border-b-2 px-3 py-2 text-sm ${status === s ? 'border-primary font-medium' : 'border-transparent text-muted-foreground'}`}
                                >
                                    {s === 'all'
                                        ? t('Tous')
                                        : t(STATUS_LABELS[s])}
                                    {s !== 'all' && counts[s]
                                        ? ` (${counts[s]})`
                                        : ''}
                                </Link>
                            ))}
                        </div>
                        {messages.data.length === 0 ? (
                            <Empty>{t('Aucun rappel envoyé.')}</Empty>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="text-xs text-muted-foreground">
                                        <tr className="border-b">
                                            <th className="py-2 text-start font-medium">
                                                {t('Envoyé le')}
                                            </th>
                                            <th className="py-2 text-start font-medium">
                                                {t('Patient')}
                                            </th>
                                            <th className="py-2 text-start font-medium">
                                                {t('Rappel')}
                                            </th>
                                            <th className="py-2 text-start font-medium">
                                                {t('Canal')}
                                            </th>
                                            <th className="py-2 text-start font-medium">
                                                {t('Statut')}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {messages.data.map((m) => (
                                            <tr
                                                key={m.id}
                                                className="border-b align-top last:border-0"
                                            >
                                                <td className="py-1.5 whitespace-nowrap">
                                                    {formatDateTime(
                                                        m.created_at,
                                                        tz,
                                                    )}
                                                </td>
                                                <td className="py-1.5">
                                                    <Link
                                                        className="hover:underline"
                                                        href={`/patients/${m.patient.id}`}
                                                    >
                                                        {m.patient.full_name}
                                                    </Link>
                                                </td>
                                                <td className="py-1.5">
                                                    {t(
                                                        KIND_LABELS[m.kind] ??
                                                            m.kind,
                                                    )}
                                                    {m.appointment_at && (
                                                        <div className="text-xs text-muted-foreground">
                                                            {t('RDV du :d', {
                                                                d: formatDateTime(
                                                                    m.appointment_at,
                                                                    tz,
                                                                ),
                                                            })}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-1.5">
                                                    {CHANNEL_LABELS[
                                                        m.channel
                                                    ] ?? m.channel}
                                                    <div
                                                        className="text-xs text-muted-foreground"
                                                        dir="ltr"
                                                    >
                                                        {m.recipient || '—'}
                                                    </div>
                                                </td>
                                                <td className="py-1.5">
                                                    <StatusPill
                                                        status={m.status}
                                                        label={t(
                                                            STATUS_LABELS[
                                                                m.status
                                                            ] ?? m.status,
                                                        )}
                                                    />
                                                    {m.error && (
                                                        <div className="text-xs text-destructive">
                                                            {m.error}
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                        {messages.last_page > 1 && (
                            <nav className="mt-3 flex flex-wrap gap-1">
                                {messages.links.map((l, i) =>
                                    l.url ? (
                                        <Link
                                            key={i}
                                            href={l.url}
                                            preserveState
                                            className={`rounded px-2 py-1 text-sm ${l.active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                                        >
                                            <span
                                                dangerouslySetInnerHTML={{
                                                    __html: l.label,
                                                }}
                                            />
                                        </Link>
                                    ) : (
                                        <span
                                            key={i}
                                            className="px-2 py-1 text-sm text-muted-foreground"
                                            dangerouslySetInnerHTML={{
                                                __html: l.label,
                                            }}
                                        />
                                    ),
                                )}
                            </nav>
                        )}
                    </Panel>

                    <div className="flex flex-col gap-4">
                        <Panel title={t('Rappels de suivi')}>
                            <p className="mb-3 text-xs text-muted-foreground">
                                {t(
                                    'Le patient reçoit un message l’invitant à prendre rendez-vous, sans le motif.',
                                )}
                            </p>
                            {followUps.length === 0 ? (
                                <Empty>
                                    {t('Aucun rappel de suivi programmé.')}
                                </Empty>
                            ) : (
                                <ul className="mb-3 divide-y text-sm">
                                    {followUps.map((f) => (
                                        <li
                                            key={f.id}
                                            className="flex items-start gap-2 py-2"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="font-medium">
                                                    <Link
                                                        className="hover:underline"
                                                        href={`/patients/${f.patient.id}`}
                                                    >
                                                        {f.patient.full_name}
                                                    </Link>
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {[
                                                        formatDate(f.due_on),
                                                        f.subject,
                                                        f.doctor,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ')}
                                                </div>
                                                {!f.consent && (
                                                    <div className="text-xs text-amber-700">
                                                        {t(
                                                            'Pas d’accord du patient pour les rappels',
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            <StatusPill
                                                status={f.status}
                                                label={t(
                                                    STATUS_LABELS[f.status] ??
                                                        f.status,
                                                )}
                                            />
                                            {canWrite && (
                                                <div className="flex flex-col items-end gap-1 text-xs">
                                                    <button
                                                        type="button"
                                                        className="text-primary underline"
                                                        onClick={() =>
                                                            router.post(
                                                                `/rappels/suivi/${f.id}`,
                                                                {
                                                                    status: 'booked',
                                                                },
                                                                {
                                                                    preserveScroll: true,
                                                                },
                                                            )
                                                        }
                                                    >
                                                        {t('RDV pris')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="text-muted-foreground underline"
                                                        onClick={() =>
                                                            router.post(
                                                                `/rappels/suivi/${f.id}`,
                                                                {
                                                                    status: 'cancelled',
                                                                },
                                                                {
                                                                    preserveScroll: true,
                                                                },
                                                            )
                                                        }
                                                    >
                                                        {t('Annuler')}
                                                    </button>
                                                </div>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {canWrite && (
                                <div className="grid gap-3 border-t pt-3">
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
                                    <div className="grid grid-cols-2 gap-3">
                                        <Field
                                            label={t('Date du rappel')}
                                            error={form.errors.due_on}
                                            required
                                        >
                                            <Input
                                                type="date"
                                                value={form.data.due_on}
                                                onChange={(e) =>
                                                    form.setData(
                                                        'due_on',
                                                        e.target.value,
                                                    )
                                                }
                                            />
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
                                                    <option
                                                        key={d.id}
                                                        value={d.id}
                                                    >
                                                        {d.name}
                                                    </option>
                                                ))}
                                            </NativeSelect>
                                        </Field>
                                    </div>
                                    <Field
                                        label={t(
                                            'Pour (interne, jamais envoyé)',
                                        )}
                                        error={form.errors.subject}
                                        required
                                    >
                                        <Input
                                            value={form.data.subject}
                                            placeholder={t(
                                                'Ex. contrôle annuel, rappel de vaccin',
                                            )}
                                            onChange={(e) =>
                                                form.setData(
                                                    'subject',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </Field>
                                    <Button
                                        onClick={submit}
                                        disabled={
                                            !patient ||
                                            !form.data.due_on ||
                                            !form.data.subject ||
                                            form.processing
                                        }
                                    >
                                        {t('Programmer le rappel')}
                                    </Button>
                                </div>
                            )}
                        </Panel>
                    </div>
                </div>
            </div>
        </>
    );
}

Reminders.layout = { breadcrumbs: [{ title: 'Rappels', href: '/rappels' }] };
