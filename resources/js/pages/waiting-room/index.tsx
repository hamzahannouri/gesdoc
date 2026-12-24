import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    DoorOpen,
    LogOut,
    PhoneCall,
    UserPlus,
    Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
    Empty,
    Field,
    NativeSelect,
    PageHeader,
    Panel,
    StatusPill,
} from '@/components/gesdoc/fields';
import { PatientPicker } from '@/components/gesdoc/patient-picker';
import { QuickPatientDialog } from '@/components/gesdoc/quick-patient-dialog';
import { Spine, SpineItem } from '@/components/gesdoc/spine';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import { formatTime, minutesSince, useTimezone } from '@/lib/format';
import { QUEUE_LABELS, STATUS_LABELS, useT } from '@/lib/i18n';
import type { AppointmentEvent, PatientSummary } from '@/types/gesdoc';

type Props = {
    queue: AppointmentEvent[];
    expected: AppointmentEvent[];
    doctors: { id: number; name: string }[];
    filters: { doctor_id: string | null };
    serverTime: string;
};

const POLL_MS = 3000;

export default function WaitingRoom({
    queue,
    expected,
    doctors,
    filters,
}: Props) {
    const t = useT();
    const tz = useTimezone();
    const can = useCan();
    const [now, setNow] = useState(Date.now());
    const [walkInOpen, setWalkInOpen] = useState(false);
    const [quickOpen, setQuickOpen] = useState(false);
    const [quickTerm, setQuickTerm] = useState('');
    const [walkIn, setWalkIn] = useState<{
        patient: PatientSummary | null;
        doctor_id: number;
        reason: string;
        is_urgent: boolean;
    }>({
        patient: null,
        doctor_id: doctors[0]?.id ?? 0,
        reason: '',
        is_urgent: false,
    });

    // SA-01: the list refreshes on its own every few seconds (polling, no websocket in the MVP).
    useEffect(() => {
        const id = window.setInterval(() => {
            if (document.visibilityState !== 'visible') {
                return;
            }
            router.reload({
                only: ['queue', 'expected', 'serverTime'],
                headers: { 'X-Background-Poll': '1' },
            });
            setNow(Date.now());
        }, POLL_MS);

        return () => window.clearInterval(id);
    }, []);

    const filterDoctor = (id: string) =>
        router.get('/salle-attente', id ? { doctor_id: id } : {}, {
            preserveState: true,
            replace: true,
        });
    const post = (url: string, data: Record<string, unknown> = {}) =>
        router.post(url, data as never, { preserveScroll: true });

    const submitWalkIn = () => {
        if (!walkIn.patient) {
            return;
        }
        router.post(
            '/salle-attente/sans-rdv',
            {
                patient_id: walkIn.patient.id,
                doctor_id: walkIn.doctor_id,
                reason: walkIn.reason,
                is_urgent: walkIn.is_urgent,
            },
            { preserveScroll: true, onSuccess: () => setWalkInOpen(false) },
        );
    };

    const waitingCount = queue.filter(
        (a) => a.queue_state === 'waiting',
    ).length;

    return (
        <>
            <Head title={t("Salle d'attente")} />
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-4 md:p-5">
                <PageHeader
                    title={t("Salle d'attente")}
                    subtitle={t(':n patient(s) en attente', {
                        n: waitingCount,
                    })}
                    actions={
                        <>
                            {doctors.length > 1 && (
                                <NativeSelect
                                    className="w-52"
                                    value={filters.doctor_id ?? ''}
                                    onChange={(e) =>
                                        filterDoctor(e.target.value)
                                    }
                                >
                                    <option value="">
                                        {t('Tous les médecins')}
                                    </option>
                                    {doctors.map((d) => (
                                        <option key={d.id} value={d.id}>
                                            {d.name}
                                        </option>
                                    ))}
                                </NativeSelect>
                            )}
                            {can('agenda.write') && (
                                <Button
                                    onClick={() => {
                                        setWalkIn({
                                            patient: null,
                                            doctor_id:
                                                Number(filters.doctor_id) ||
                                                doctors[0]?.id,
                                            reason: '',
                                            is_urgent: false,
                                        });
                                        setWalkInOpen(true);
                                    }}
                                >
                                    <UserPlus className="size-4" />{' '}
                                    {t('Patient sans rendez-vous')}
                                </Button>
                            )}
                        </>
                    }
                />

                <div className="grid items-start gap-3 lg:grid-cols-3">
                    <Panel title={t('File du jour')} className="lg:col-span-2">
                        {queue.length === 0 ? (
                            <Empty>
                                {t(
                                    "Personne en salle d'attente pour l'instant.",
                                )}
                            </Empty>
                        ) : (
                            <Spine>
                                {queue.map((a) => {
                                    const waited = a.arrived_at
                                        ? minutesSince(a.arrived_at, now)
                                        : 0;
                                    const late =
                                        a.queue_state === 'waiting' &&
                                        waited >= 30;

                                    return (
                                        <SpineItem
                                            key={a.id}
                                            status={a.queue_state ?? a.status}
                                            current={
                                                a.queue_state ===
                                                'in_consultation'
                                            }
                                            time={
                                                <>
                                                    <span className="block">
                                                        {a.source === 'walk_in'
                                                            ? t('Sans RDV')
                                                            : formatTime(
                                                                  a.starts_at,
                                                                  tz,
                                                              )}
                                                    </span>
                                                    {a.arrived_at && (
                                                        <span className="block text-xs font-normal text-muted-foreground">
                                                            {t('arr.')}{' '}
                                                            {formatTime(
                                                                a.arrived_at,
                                                                tz,
                                                            )}
                                                        </span>
                                                    )}
                                                </>
                                            }
                                        >
                                            <div className="min-w-48 flex-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    {a.is_urgent && (
                                                        <span className="flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                                                            <AlertTriangle className="size-3" />
                                                            {t('Urgence')}
                                                        </span>
                                                    )}
                                                    <Link
                                                        href={`/patients/${a.patient?.id}`}
                                                        className="text-[15px] font-semibold hover:underline"
                                                    >
                                                        {a.patient?.full_name}
                                                    </Link>
                                                    <span className="text-xs text-muted-foreground">
                                                        {a.patient?.file_number}
                                                    </span>
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {a.doctor}{' '}
                                                    {a.type
                                                        ? `· ${a.type.name}`
                                                        : ''}{' '}
                                                    {a.reason
                                                        ? `· ${a.reason}`
                                                        : ''}
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-start gap-1 sm:items-end">
                                                <StatusPill
                                                    status={
                                                        a.queue_state ??
                                                        a.status
                                                    }
                                                    label={t(
                                                        QUEUE_LABELS[
                                                            a.queue_state ?? ''
                                                        ] ??
                                                            STATUS_LABELS[
                                                                a.status
                                                            ],
                                                    )}
                                                />
                                                {a.queue_state ===
                                                    'waiting' && (
                                                    <span
                                                        className={`text-xs tabular-nums ${late ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}
                                                    >
                                                        {t(
                                                            'attend depuis :n min',
                                                            { n: waited },
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap gap-1">
                                                {a.queue_state === 'waiting' &&
                                                    can('consult.perform') && (
                                                        <Button
                                                            size="sm"
                                                            onClick={() =>
                                                                post(
                                                                    `/appointments/${a.id}/call`,
                                                                )
                                                            }
                                                        >
                                                            <PhoneCall className="size-4" />{' '}
                                                            {t('Appeler')}
                                                        </Button>
                                                    )}
                                                {a.queue_state ===
                                                    'in_consultation' &&
                                                    a.consultation_id &&
                                                    can('consult.perform') && (
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            asChild
                                                        >
                                                            <Link
                                                                href={`/consultations/${a.consultation_id}`}
                                                            >
                                                                <DoorOpen className="size-4" />{' '}
                                                                {t('Ouvrir')}
                                                            </Link>
                                                        </Button>
                                                    )}
                                                {a.queue_state === 'to_pay' &&
                                                    can('billing.write') &&
                                                    a.patient && (
                                                        <Button
                                                            size="sm"
                                                            asChild
                                                        >
                                                            <Link
                                                                href={`/caisse/patients/${a.patient.id}`}
                                                            >
                                                                <Wallet className="size-4" />{' '}
                                                                {t('Encaisser')}
                                                            </Link>
                                                        </Button>
                                                    )}
                                                {a.queue_state === 'waiting' &&
                                                    can('agenda.write') && (
                                                        <Button
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() =>
                                                                post(
                                                                    `/appointments/${a.id}/urgent`,
                                                                )
                                                            }
                                                        >
                                                            {a.is_urgent
                                                                ? t(
                                                                      'Retirer urgence',
                                                                  )
                                                                : t('Urgence')}
                                                        </Button>
                                                    )}
                                                {a.queue_state === 'to_pay' &&
                                                    can('agenda.write') && (
                                                        <Button
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() =>
                                                                post(
                                                                    `/appointments/${a.id}/leave`,
                                                                )
                                                            }
                                                            title={t(
                                                                'Marquer parti',
                                                            )}
                                                        >
                                                            <LogOut className="size-4" />
                                                        </Button>
                                                    )}
                                            </div>
                                        </SpineItem>
                                    );
                                })}
                            </Spine>
                        )}
                    </Panel>

                    <Panel title={t("Attendus aujourd'hui")}>
                        {expected.length === 0 ? (
                            <Empty>
                                {t('Aucun autre rendez-vous attendu.')}
                            </Empty>
                        ) : (
                            <Spine>
                                {expected.map((a) => (
                                    <SpineItem
                                        key={a.id}
                                        status={a.status}
                                        time={formatTime(a.starts_at, tz)}
                                    >
                                        <span className="min-w-0 flex-1 truncate">
                                            {a.patient?.full_name}
                                        </span>
                                        {can('agenda.write') && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() =>
                                                    post(
                                                        `/appointments/${a.id}/status`,
                                                        { status: 'arrived' },
                                                    )
                                                }
                                            >
                                                {t('Arrivé')}
                                            </Button>
                                        )}
                                    </SpineItem>
                                ))}
                            </Spine>
                        )}
                    </Panel>
                </div>
            </div>

            <Dialog open={walkInOpen} onOpenChange={setWalkInOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {t('Patient sans rendez-vous')}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <Field label={t('Patient')} required>
                            <PatientPicker
                                value={walkIn.patient}
                                onChange={(p) =>
                                    setWalkIn({ ...walkIn, patient: p })
                                }
                                autoFocus
                                onCreate={(term) => {
                                    setQuickTerm(term);
                                    setQuickOpen(true);
                                }}
                            />
                        </Field>
                        <Field label={t('Médecin')}>
                            <NativeSelect
                                value={walkIn.doctor_id}
                                onChange={(e) =>
                                    setWalkIn({
                                        ...walkIn,
                                        doctor_id: Number(e.target.value),
                                    })
                                }
                            >
                                {doctors.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.name}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        <Field label={t('Motif')}>
                            <Input
                                value={walkIn.reason}
                                onChange={(e) =>
                                    setWalkIn({
                                        ...walkIn,
                                        reason: e.target.value,
                                    })
                                }
                            />
                        </Field>
                        <label className="flex items-center gap-2 text-sm">
                            <input
                                type="checkbox"
                                checked={walkIn.is_urgent}
                                onChange={(e) =>
                                    setWalkIn({
                                        ...walkIn,
                                        is_urgent: e.target.checked,
                                    })
                                }
                            />
                            {t('Urgence (passe en tête de file)')}
                        </label>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setWalkInOpen(false)}
                        >
                            {t('Annuler')}
                        </Button>
                        <Button
                            disabled={!walkIn.patient}
                            onClick={submitWalkIn}
                        >
                            {t('Ajouter à la file')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <QuickPatientDialog
                open={quickOpen}
                onOpenChange={setQuickOpen}
                initialTerm={quickTerm}
                onCreated={(p) => setWalkIn((w) => ({ ...w, patient: p }))}
            />
        </>
    );
}

WaitingRoom.layout = {
    breadcrumbs: [{ title: "Salle d'attente", href: '/salle-attente' }],
};
