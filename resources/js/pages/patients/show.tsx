import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    Archive,
    FileDown,
    Pencil,
    Stethoscope,
    Trash2,
    Wallet,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
    Empty,
    Field,
    NativeSelect,
    Panel,
    StatusPill,
    Textarea,
} from '@/components/gesdoc/fields';
import {
    PatientFilesPanel,
    type PatientFileRow,
} from '@/components/gesdoc/patient-files';
import {
    KeyResults,
    LabEntryDialog,
    LabPanel,
    type KeyResult,
    type LabResultRow,
    type LabTestRow,
} from '@/components/gesdoc/patient-lab';
import { Spine, SpineItem } from '@/components/gesdoc/spine';
import { Sparkline } from '@/components/gesdoc/sparkline';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import {
    formatDate,
    formatDateTime,
    formatTime,
    money,
    useTimezone,
} from '@/lib/format';
import {
    COVERAGE_LABELS,
    HISTORY_LABELS,
    INVOICE_STATUS_LABELS,
    STATUS_LABELS,
    useT,
} from '@/lib/i18n';
import type { AppointmentEvent } from '@/types/gesdoc';

type History = {
    id: number;
    type: string;
    label: string;
    icd10: string | null;
    note: string | null;
    active: boolean;
    date: string | null;
};
type ConsultationRow = {
    id: number;
    status: string;
    started_at: string;
    doctor: string | null;
    reason: string | null;
    diagnosis: string | null;
    vitals: Record<string, number | null>;
};
type Props = {
    patient: Record<string, any>;
    appointments: AppointmentEvent[];
    balanceCents: number | null;
    invoices: {
        id: number;
        number: string;
        total_cents: number;
        status: string;
        created_at: string;
    }[];
    clinical: boolean;
    historyTypes: string[];
    noShowThreshold: number;
    history?: History[];
    consultations?: ConsultationRow[];
    prescriptions?: {
        id: number;
        number: string;
        type: string;
        status: string;
        issued_at: string;
    }[];
    documents?: {
        id: number;
        number: string;
        type: string;
        title: string;
        issued_at: string;
    }[];
    files?: PatientFileRow[];
    fileCategories?: string[];
    labTests?: LabTestRow[];
    labResults?: LabResultRow[];
    keyResults?: KeyResult[];
    vitalsSeries?: {
        date: string;
        weight: number | null;
        bp_systolic: number | null;
        bp_diastolic: number | null;
        glycemia: number | null;
        bmi: number | null;
    }[];
};

type Tab =
    | 'resume'
    | 'antecedents'
    | 'consultations'
    | 'documents'
    | 'fichiers'
    | 'resultats'
    | 'courbes'
    | 'rdv'
    | 'factures';

export default function PatientShow(props: Props) {
    const {
        patient,
        appointments,
        balanceCents,
        invoices,
        clinical,
        historyTypes,
        noShowThreshold,
    } = props;
    const t = useT();
    const tz = useTimezone();
    const can = useCan();
    const [tab, setTab] = useState<Tab>('resume');
    const [openFile, setOpenFile] = useState<number | null>(null);
    const [labEntry, setLabEntry] = useState(false);
    const [newHistory, setNewHistory] = useState({
        type: 'medical',
        label: '',
        icd10: '',
        date: '',
        note: '',
    });

    const allergies = (props.history ?? []).filter(
        (h) => h.type === 'allergy' && h.active,
    );
    const tabs: [Tab, string, boolean][] = [
        ['resume', 'Résumé', true],
        ['antecedents', 'Antécédents', clinical],
        ['consultations', 'Consultations', clinical],
        ['documents', 'Ordonnances et documents', clinical],
        ['fichiers', 'Documents scannés', props.files !== undefined],
        ['resultats', 'Résultats', clinical && props.labResults !== undefined],
        ['courbes', 'Courbes', clinical],
        ['rdv', 'Rendez-vous', true],
        ['factures', 'Factures', balanceCents !== null],
    ];

    const addHistory = (e: React.FormEvent) => {
        e.preventDefault();
        router.post(`/patients/${patient.id}/history`, newHistory, {
            preserveScroll: true,
            onSuccess: () =>
                setNewHistory({
                    ...newHistory,
                    label: '',
                    icd10: '',
                    date: '',
                    note: '',
                }),
        });
    };

    const series = props.vitalsSeries ?? [];
    const pick = (k: keyof (typeof series)[number]) =>
        series.map((s) => ({ date: s.date, value: s[k] as number | null }));

    return (
        <>
            <Head title={patient.full_name} />
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-4 md:p-5">
                <IdentityBand
                    initials={String(patient.full_name)
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((w: string) => w[0])
                        .join('')}
                    title={
                        <span className="flex flex-wrap items-baseline gap-x-2">
                            {patient.full_name}
                            {(patient.last_name_ar ||
                                patient.first_name_ar) && (
                                <bdi className="text-base font-normal text-muted-foreground">
                                    {patient.last_name_ar}{' '}
                                    {patient.first_name_ar}
                                </bdi>
                            )}
                            {patient.archived_at && (
                                <span className="rounded bg-muted px-2 text-xs">
                                    {t('Archivé')}
                                </span>
                            )}
                        </span>
                    }
                    subtitle={`${t('Dossier')} ${patient.file_number} · ${patient.sex === 'F' ? t('Féminin') : t('Masculin')}${patient.age !== null ? ` · ${t(':n ans', { n: patient.age })}` : ''}`}
                    actions={
                        <>
                            {can('consult.perform') && (
                                <Button
                                    onClick={() =>
                                        router.post(
                                            `/patients/${patient.id}/consultations`,
                                        )
                                    }
                                >
                                    <Stethoscope className="size-4" />{' '}
                                    {t('Démarrer une consultation')}
                                </Button>
                            )}
                            {can('billing.write') && (
                                <Button variant="outline" asChild>
                                    <Link
                                        href={`/caisse/patients/${patient.id}`}
                                    >
                                        <Wallet className="size-4" />{' '}
                                        {t('Encaisser')}
                                    </Link>
                                </Button>
                            )}
                            {can('patients.write') && (
                                <Button variant="outline" asChild>
                                    <Link href={`/patients/${patient.id}/edit`}>
                                        <Pencil className="size-4" />{' '}
                                        {t('Modifier')}
                                    </Link>
                                </Button>
                            )}
                            {clinical && (
                                <Button variant="ghost" asChild>
                                    <a
                                        href={`/patients/${patient.id}/export`}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        <FileDown className="size-4" />{' '}
                                        {t('Exporter')}
                                    </a>
                                </Button>
                            )}
                            {can('patients.write') && (
                                <Button
                                    variant="ghost"
                                    onClick={() =>
                                        window.confirm(
                                            patient.archived_at
                                                ? t('Réactiver ce dossier ?')
                                                : t(
                                                      'Archiver ce dossier ? Il ne sera pas supprimé.',
                                                  ),
                                        ) &&
                                        router.post(
                                            `/patients/${patient.id}/archive`,
                                        )
                                    }
                                >
                                    <Archive className="size-4" />{' '}
                                    {patient.archived_at
                                        ? t('Réactiver')
                                        : t('Archiver')}
                                </Button>
                            )}
                        </>
                    }
                    alerts={
                        (allergies.length > 0 ||
                            patient.no_show_count >= noShowThreshold ||
                            (balanceCents ?? 0) > 0) && (
                            <div className="flex flex-wrap gap-2">
                                {allergies.length > 0 && (
                                    <span className="flex items-center gap-1 rounded-md bg-red-700 px-2 py-1 text-sm font-semibold text-white">
                                        <AlertTriangle className="size-4" />{' '}
                                        {t('Allergies')} :{' '}
                                        {allergies
                                            .map((a) => a.label)
                                            .join(', ')}
                                    </span>
                                )}
                                {patient.no_show_count >= noShowThreshold && (
                                    <span className="rounded-md bg-amber-100 px-2 py-1 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                                        {t(':n absence(s) sur 12 mois', {
                                            n: patient.no_show_count,
                                        })}
                                    </span>
                                )}
                                {(balanceCents ?? 0) > 0 && (
                                    <span className="rounded-md bg-rose-100 px-2 py-1 text-sm text-rose-900 dark:bg-rose-950 dark:text-rose-200">
                                        {t('Reste dû')} : {money(balanceCents)}
                                    </span>
                                )}
                            </div>
                        )
                    }
                />

                <nav
                    aria-label={t('Sections du dossier')}
                    className="flex gap-1 overflow-x-auto border-b"
                >
                    {tabs
                        .filter(([, , show]) => show)
                        .map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setTab(key)}
                                aria-current={tab === key ? 'true' : undefined}
                                className={`shrink-0 border-b-[3px] px-3 py-2 text-sm whitespace-nowrap focus-visible:-outline-offset-2 ${tab === key ? 'border-primary font-semibold text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                            >
                                {t(label)}
                            </button>
                        ))}
                </nav>

                {tab === 'resume' && (
                    <div className="grid items-start gap-3 lg:grid-cols-2">
                        <Panel title={t('Identité et contact')}>
                            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                                {[
                                    [
                                        'Date de naissance',
                                        patient.birth_date
                                            ? formatDate(
                                                  patient.birth_date,
                                                  'UTC',
                                              )
                                            : '—',
                                    ],
                                    ['CIN', patient.cin ?? '—'],
                                    ['Téléphone', patient.phone ?? '—'],
                                    ['E-mail', patient.email ?? '—'],
                                    [
                                        'Adresse',
                                        [patient.address, patient.city]
                                            .filter(Boolean)
                                            .join(', ') || '—',
                                    ],
                                    ['Profession', patient.profession ?? '—'],
                                    [
                                        'Personne à prévenir',
                                        [
                                            patient.emergency_contact_name,
                                            patient.emergency_contact_phone,
                                        ]
                                            .filter(Boolean)
                                            .join(' · ') || '—',
                                    ],
                                    ...(patient.is_minor
                                        ? [
                                              [
                                                  'Tuteur',
                                                  [
                                                      patient.guardian_name,
                                                      patient.guardian_relation,
                                                      patient.guardian_phone,
                                                  ]
                                                      .filter(Boolean)
                                                      .join(' · '),
                                              ],
                                          ]
                                        : []),
                                    [
                                        'Couverture',
                                        `${t(COVERAGE_LABELS[patient.coverage_type] ?? patient.coverage_type)} ${patient.coverage_organism ?? ''} ${patient.coverage_number ?? ''}`,
                                    ],
                                    [
                                        'Consentement données',
                                        patient.consent_data_at
                                            ? formatDate(
                                                  patient.consent_data_at,
                                                  tz,
                                              )
                                            : t('Non recueilli'),
                                    ],
                                ].map(([k, v]) => (
                                    <div key={k} className="contents">
                                        <dt className="text-muted-foreground">
                                            {t(k)}
                                        </dt>
                                        <dd>{v}</dd>
                                    </div>
                                ))}
                            </dl>
                            {patient.admin_notes && (
                                <p className="mt-3 rounded bg-muted p-2 text-sm">
                                    {patient.admin_notes}
                                </p>
                            )}
                        </Panel>
                        <Panel title={t('Prochains et derniers rendez-vous')}>
                            {appointments.length === 0 ? (
                                <Empty>{t('Aucun rendez-vous.')}</Empty>
                            ) : (
                                <AppointmentList
                                    items={appointments.slice(0, 6)}
                                />
                            )}
                        </Panel>
                        {clinical && (
                            <Panel title={t('Antécédents actifs')}>
                                {(props.history ?? []).filter((h) => h.active)
                                    .length === 0 ? (
                                    <Empty>
                                        {t('Aucun antécédent renseigné.')}
                                    </Empty>
                                ) : (
                                    <ul className="grid gap-1 text-sm">
                                        {(props.history ?? [])
                                            .filter((h) => h.active)
                                            .map((h) => (
                                                <li key={h.id}>
                                                    <span className="text-muted-foreground">
                                                        {t(
                                                            HISTORY_LABELS[
                                                                h.type
                                                            ],
                                                        )}{' '}
                                                        :
                                                    </span>{' '}
                                                    {h.label}
                                                </li>
                                            ))}
                                    </ul>
                                )}
                            </Panel>
                        )}
                        {clinical && props.keyResults !== undefined && (
                            <Panel title={t('Derniers résultats clés')}>
                                <KeyResults items={props.keyResults} />
                            </Panel>
                        )}
                        {clinical && (
                            <Panel title={t('Dernières consultations')}>
                                <ConsultationList
                                    items={(props.consultations ?? []).slice(
                                        0,
                                        5,
                                    )}
                                />
                            </Panel>
                        )}
                    </div>
                )}

                {tab === 'antecedents' && clinical && (
                    <div className="grid gap-4 lg:grid-cols-3">
                        <div className="grid gap-4 lg:col-span-2">
                            {historyTypes.map((type) => {
                                const items = (props.history ?? []).filter(
                                    (h) => h.type === type,
                                );

                                return (
                                    <Panel
                                        key={type}
                                        title={t(HISTORY_LABELS[type])}
                                    >
                                        {items.length === 0 ? (
                                            <p className="text-sm text-muted-foreground">
                                                —
                                            </p>
                                        ) : (
                                            <ul className="divide-y text-sm">
                                                {items.map((h) => (
                                                    <li
                                                        key={h.id}
                                                        className={`flex items-start gap-2 py-1.5 ${h.active ? '' : 'line-through opacity-50'}`}
                                                    >
                                                        <div className="flex-1">
                                                            <span className="font-medium">
                                                                {h.label}
                                                            </span>
                                                            {h.icd10 && (
                                                                <span className="ms-2 text-xs text-muted-foreground">
                                                                    CIM-10{' '}
                                                                    {h.icd10}
                                                                </span>
                                                            )}
                                                            {h.date && (
                                                                <span className="ms-2 text-xs text-muted-foreground">
                                                                    {h.date}
                                                                </span>
                                                            )}
                                                            {h.note && (
                                                                <div className="text-xs text-muted-foreground">
                                                                    {h.note}
                                                                </div>
                                                            )}
                                                        </div>
                                                        {h.active &&
                                                            can(
                                                                'clinical.write',
                                                            ) && (
                                                                <button
                                                                    type="button"
                                                                    className="text-muted-foreground hover:text-destructive"
                                                                    title={t(
                                                                        'Désactiver',
                                                                    )}
                                                                    onClick={() =>
                                                                        router.delete(
                                                                            `/history/${h.id}`,
                                                                            {
                                                                                preserveScroll: true,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    <Trash2 className="size-4" />
                                                                </button>
                                                            )}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </Panel>
                                );
                            })}
                        </div>
                        {can('clinical.write') && (
                            <Panel title={t('Ajouter un antécédent')}>
                                <form
                                    onSubmit={addHistory}
                                    className="grid gap-3"
                                >
                                    <Field label={t('Type')}>
                                        <NativeSelect
                                            value={newHistory.type}
                                            onChange={(e) =>
                                                setNewHistory({
                                                    ...newHistory,
                                                    type: e.target.value,
                                                })
                                            }
                                        >
                                            {historyTypes.map((ty) => (
                                                <option key={ty} value={ty}>
                                                    {t(HISTORY_LABELS[ty])}
                                                </option>
                                            ))}
                                        </NativeSelect>
                                    </Field>
                                    <Field label={t('Libellé')} required>
                                        <Input
                                            value={newHistory.label}
                                            onChange={(e) =>
                                                setNewHistory({
                                                    ...newHistory,
                                                    label: e.target.value,
                                                })
                                            }
                                        />
                                    </Field>
                                    <div className="grid grid-cols-2 gap-3">
                                        <Field label={t('Code CIM-10')}>
                                            <Input
                                                value={newHistory.icd10}
                                                onChange={(e) =>
                                                    setNewHistory({
                                                        ...newHistory,
                                                        icd10: e.target.value,
                                                    })
                                                }
                                            />
                                        </Field>
                                        <Field label={t('Date')}>
                                            <Input
                                                type="date"
                                                value={newHistory.date}
                                                onChange={(e) =>
                                                    setNewHistory({
                                                        ...newHistory,
                                                        date: e.target.value,
                                                    })
                                                }
                                            />
                                        </Field>
                                    </div>
                                    <Field label={t('Note')}>
                                        <Textarea
                                            rows={2}
                                            value={newHistory.note}
                                            onChange={(e) =>
                                                setNewHistory({
                                                    ...newHistory,
                                                    note: e.target.value,
                                                })
                                            }
                                        />
                                    </Field>
                                    <Button
                                        type="submit"
                                        disabled={!newHistory.label}
                                    >
                                        {t('Ajouter')}
                                    </Button>
                                </form>
                            </Panel>
                        )}
                    </div>
                )}

                {tab === 'consultations' && clinical && (
                    <Panel>
                        <ConsultationList items={props.consultations ?? []} />
                    </Panel>
                )}

                {tab === 'documents' && clinical && (
                    <div className="grid gap-4 lg:grid-cols-2">
                        <Panel title={t('Ordonnances')}>
                            {(props.prescriptions ?? []).length === 0 ? (
                                <Empty>{t('Aucune ordonnance.')}</Empty>
                            ) : (
                                <ul className="divide-y text-sm">
                                    {(props.prescriptions ?? []).map((p) => (
                                        <li
                                            key={p.id}
                                            className="flex items-center gap-2 py-1.5"
                                        >
                                            <span className="flex-1">
                                                {p.number} ·{' '}
                                                {t(
                                                    p.type === 'medicaments'
                                                        ? 'Médicaments'
                                                        : p.type === 'biologie'
                                                          ? 'Biologie'
                                                          : 'Imagerie',
                                                )}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {formatDate(p.issued_at, tz)}
                                            </span>
                                            {p.status === 'cancelled' && (
                                                <span className="text-xs text-red-600">
                                                    {t('Annulée')}
                                                </span>
                                            )}
                                            <a
                                                className="text-primary underline"
                                                href={`/prescriptions/${p.id}/print`}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                {t('Imprimer')}
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                        <Panel title={t('Certificats et courriers')}>
                            {(props.documents ?? []).length === 0 ? (
                                <Empty>{t('Aucun document.')}</Empty>
                            ) : (
                                <ul className="divide-y text-sm">
                                    {(props.documents ?? []).map((d) => (
                                        <li
                                            key={d.id}
                                            className="flex items-center gap-2 py-1.5"
                                        >
                                            <span className="flex-1">
                                                {d.number} · {d.title}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {formatDate(d.issued_at, tz)}
                                            </span>
                                            <a
                                                className="text-primary underline"
                                                href={`/documents/${d.id}/print`}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                {t('Imprimer')}
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    </div>
                )}

                {tab === 'fichiers' && props.files && (
                    <div className="flex flex-col gap-3">
                        {!clinical && (props.labTests ?? []).length > 0 && (
                            <Button
                                variant="outline"
                                className="self-start"
                                onClick={() => setLabEntry(true)}
                            >
                                {t('Saisir des résultats')}
                            </Button>
                        )}
                        <PatientFilesPanel
                            patientId={patient.id}
                            files={props.files}
                            categories={props.fileCategories ?? []}
                            canOpen={clinical}
                            canDelete={can('clinical.write')}
                            viewRequest={openFile}
                        />
                        {labEntry && (
                            <LabEntryDialog
                                patientId={patient.id}
                                tests={props.labTests ?? []}
                                files={props.files}
                                onClose={() => setLabEntry(false)}
                            />
                        )}
                    </div>
                )}

                {tab === 'resultats' && clinical && props.labResults && (
                    <LabPanel
                        patientId={patient.id}
                        tests={props.labTests ?? []}
                        results={props.labResults}
                        files={props.files ?? []}
                        canCorrect={can('clinical.write')}
                        onOpenFile={(id) => {
                            setOpenFile(null);
                            setTab('fichiers');
                            setTimeout(() => setOpenFile(id), 0);
                        }}
                    />
                )}

                {tab === 'courbes' &&
                    clinical &&
                    (series.length === 0 ? (
                        <Empty>
                            {t('Pas encore de mesures enregistrées.')}
                        </Empty>
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            <Sparkline
                                label={t('Poids')}
                                unit="kg"
                                points={pick('weight')}
                            />
                            <Sparkline
                                label={t('IMC')}
                                points={pick('bmi')}
                                warnAbove={30}
                            />
                            <Sparkline
                                label={t('Tension systolique')}
                                unit="mmHg"
                                points={pick('bp_systolic')}
                                warnAbove={140}
                            />
                            <Sparkline
                                label={t('Tension diastolique')}
                                unit="mmHg"
                                points={pick('bp_diastolic')}
                                warnAbove={90}
                            />
                            <Sparkline
                                label={t('Glycémie')}
                                unit="g/L"
                                points={pick('glycemia')}
                                warnAbove={1.26}
                            />
                        </div>
                    ))}

                {tab === 'rdv' && (
                    <Panel>
                        {appointments.length === 0 ? (
                            <Empty>{t('Aucun rendez-vous.')}</Empty>
                        ) : (
                            <AppointmentList items={appointments} />
                        )}
                    </Panel>
                )}

                {tab === 'factures' && (
                    <Panel
                        title={
                            balanceCents !== null
                                ? `${t('Reste dû')} : ${money(balanceCents)}`
                                : undefined
                        }
                    >
                        {invoices.length === 0 ? (
                            <Empty>{t('Aucune facture.')}</Empty>
                        ) : (
                            <ul className="divide-y text-sm">
                                {invoices.map((i) => (
                                    <li
                                        key={i.id}
                                        className="flex items-center gap-2 py-1.5"
                                    >
                                        <span className="flex-1">
                                            {i.number}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            {formatDate(i.created_at, tz)}
                                        </span>
                                        <span className="tabular-nums">
                                            {money(i.total_cents)}
                                        </span>
                                        <StatusPill
                                            status={i.status}
                                            label={t(
                                                INVOICE_STATUS_LABELS[
                                                    i.status
                                                ] ?? i.status,
                                            )}
                                        />
                                        <a
                                            className="text-primary underline"
                                            href={`/factures/${i.id}/print`}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            {t('Imprimer')}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>
                )}
            </div>
        </>
    );
}

/** Who is this: name, file, alerts and actions, always above the sections. */
function IdentityBand({
    initials,
    title,
    subtitle,
    actions,
    alerts,
}: {
    initials: string;
    title: ReactNode;
    subtitle: string;
    actions: ReactNode;
    alerts: ReactNode;
}) {
    return (
        <header className="flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <span
                        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-base font-bold text-secondary-foreground"
                        aria-hidden
                    >
                        {initials}
                    </span>
                    <div className="min-w-0">
                        <h1 className="text-2xl leading-tight font-bold break-words">
                            {title}
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            {subtitle}
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {actions}
                </div>
            </div>
            {alerts}
        </header>
    );
}

function AppointmentList({ items }: { items: AppointmentEvent[] }) {
    const t = useT();
    const tz = useTimezone();

    return (
        <Spine className="gd-spine-dated">
            {items.map((a) => (
                <SpineItem
                    key={a.id}
                    status={a.status}
                    time={
                        <>
                            <span className="block">
                                {formatDate(a.starts_at, tz)}
                            </span>
                            <span className="block text-xs font-normal text-muted-foreground">
                                {formatTime(a.starts_at, tz)}
                            </span>
                        </>
                    }
                >
                    <span className="min-w-32 flex-1">
                        {a.doctor} {a.type ? `· ${a.type.name}` : ''}
                    </span>
                    <StatusPill
                        status={a.status}
                        label={t(STATUS_LABELS[a.status] ?? a.status)}
                    />
                </SpineItem>
            ))}
        </Spine>
    );
}

function ConsultationList({ items }: { items: ConsultationRow[] }) {
    const t = useT();
    const tz = useTimezone();
    const can = useCan();
    if (items.length === 0) {
        return <Empty>{t('Aucune consultation.')}</Empty>;
    }

    return (
        <ul className="divide-y text-sm">
            {items.map((c) => (
                <li key={c.id} className="py-2">
                    <div className="flex items-center gap-2">
                        <span className="font-medium tabular-nums">
                            {formatDateTime(c.started_at, tz)}
                        </span>
                        <span className="text-muted-foreground">
                            {c.doctor}
                        </span>
                        {c.status === 'open' && (
                            <span className="rounded bg-sky-100 px-1.5 text-xs text-sky-800">
                                {t('En cours')}
                            </span>
                        )}
                        {can('consult.perform') && (
                            <Link
                                className="ms-auto text-primary underline"
                                href={`/consultations/${c.id}`}
                            >
                                {t('Ouvrir')}
                            </Link>
                        )}
                    </div>
                    {(c.reason || c.diagnosis) && (
                        <div className="text-muted-foreground">
                            {c.reason}
                            {c.diagnosis ? ` → ${c.diagnosis}` : ''}
                        </div>
                    )}
                </li>
            ))}
        </ul>
    );
}

PatientShow.layout = {
    breadcrumbs: [
        { title: 'Patients', href: '/patients' },
        { title: 'Dossier', href: '#' },
    ],
};
