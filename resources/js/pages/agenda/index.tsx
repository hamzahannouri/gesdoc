import type {
    DateSelectArg,
    EventClickArg,
    EventContentArg,
    EventDropArg,
    EventInput,
    EventSourceFuncArg,
} from '@fullcalendar/core';
import arLocale from '@fullcalendar/core/locales/ar-ma';
import frLocale from '@fullcalendar/core/locales/fr';
import dayGridPlugin from '@fullcalendar/daygrid';
import type { EventResizeDoneArg } from '@fullcalendar/interaction';
import interactionPlugin from '@fullcalendar/interaction';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import { Head, Link } from '@inertiajs/react';
import { AlertTriangle, Ban, Plus, Printer, Siren } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
    Field,
    NativeSelect,
    PageHeader,
    StatusPill,
    Textarea,
} from '@/components/gesdoc/fields';
import { PatientPicker } from '@/components/gesdoc/patient-picker';
import { QuickPatientDialog } from '@/components/gesdoc/quick-patient-dialog';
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
import { formatDateTime, formatTime, useTimezone } from '@/lib/format';
import { getJson, HttpError, http, postJson, qs } from '@/lib/http';
import { STATUS_LABELS, useLocale, useT } from '@/lib/i18n';
import type {
    AppointmentEvent,
    AppointmentType,
    Doctor,
    PatientSummary,
} from '@/types/gesdoc';

type Block = {
    id: number;
    doctor_id: number | null;
    kind: string;
    label: string | null;
    starts_at: string;
    ends_at: string;
};
type Schedule = {
    doctor_id: number;
    weekday: number;
    starts_at: string;
    ends_at: string;
};

type Props = {
    doctors: Doctor[];
    types: AppointmentType[];
    blockKinds: string[];
    settings: { opening_time: string; closing_time: string };
    schedules: Schedule[];
};

const BLOCK_LABELS: Record<string, string> = {
    conge: 'Congé',
    visite: 'Visite à domicile',
    reunion: 'Réunion',
    garde: 'Garde',
    ferie: 'Jour férié',
    autre: 'Autre',
};

/** "2026-12-14T09:30" in the browser's local time (FullCalendar timeZone 'local'). */
function toLocalInput(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');

    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AgendaIndex({
    doctors,
    types,
    blockKinds,
    settings,
    schedules,
}: Props) {
    const t = useT();
    const tz = useTimezone();
    const can = useCan();
    const { locale, dir } = useLocale();
    const calendar = useRef<FullCalendar>(null);
    const [doctorId, setDoctorId] = useState<number | ''>(
        doctors.length === 1 ? doctors[0].id : '',
    );
    const writable = can('agenda.write');

    // Create dialog
    const [createOpen, setCreateOpen] = useState(false);
    const [patient, setPatient] = useState<PatientSummary | null>(null);
    const [form, setForm] = useState({
        doctor_id: doctors[0]?.id ?? 0,
        appointment_type_id: types[0]?.id ?? 0,
        starts_at: '',
        ends_at: '',
        reason: '',
        notes: '',
    });
    const [conflict, setConflict] = useState<string | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [quickOpen, setQuickOpen] = useState(false);
    const [quickTerm, setQuickTerm] = useState('');

    // Detail dialog
    const [selected, setSelected] = useState<AppointmentEvent | null>(null);
    const [cancelReason, setCancelReason] = useState('');

    // Block dialog
    const [blockOpen, setBlockOpen] = useState(false);
    const [block, setBlock] = useState({
        doctor_id: '' as number | '',
        kind: 'conge',
        label: '',
        starts_at: '',
        ends_at: '',
    });

    const refetch = () => calendar.current?.getApi().refetchEvents();

    const businessHours = useMemo(() => {
        const list = schedules.filter(
            (s) => !doctorId || s.doctor_id === doctorId,
        );
        if (!list.length) {
            return {
                daysOfWeek: [1, 2, 3, 4, 5, 6],
                startTime: settings.opening_time,
                endTime: settings.closing_time,
            };
        }

        return list.map((s) => ({
            daysOfWeek: [s.weekday % 7],
            startTime: s.starts_at.slice(0, 5),
            endTime: s.ends_at.slice(0, 5),
        }));
    }, [schedules, doctorId, settings]);

    const doctorColor = (id: number) =>
        doctors.find((d) => d.id === id)?.color ?? '#2563eb';

    const fetchEvents = async (
        info: EventSourceFuncArg,
    ): Promise<EventInput[]> => {
        const data = await getJson<{
            appointments: AppointmentEvent[];
            blocks: Block[];
        }>(
            `/agenda/events${qs({ start: info.startStr, end: info.endStr, doctor_id: doctorId })}`,
        );
        const appts: EventInput[] = data.appointments
            .filter((a) => a.status !== 'cancelled')
            .map((a) => ({
                id: `a${a.id}`,
                title: `${a.patient?.full_name ?? '—'}${a.type ? ` · ${a.type.name}` : ''}`,
                start: a.starts_at,
                end: a.ends_at,
                backgroundColor: 'transparent',
                borderColor: 'transparent',
                classNames: [
                    'gd-ev',
                    a.forced_overbooking ? 'gd-overbooked' : '',
                    `gd-status-${a.status}`,
                    a.is_urgent ? 'gd-urgent' : '',
                ],
                editable:
                    writable && ['planned', 'confirmed'].includes(a.status),
                extendedProps: {
                    kind: 'appointment',
                    appointment: a,
                    color:
                        a.status === 'no_show'
                            ? '#94a3b8'
                            : (a.type?.color ?? doctorColor(a.doctor_id)),
                    doctorColor: doctorColor(a.doctor_id),
                },
            }));
        const blocks: EventInput[] = data.blocks.map((b) => ({
            id: `b${b.id}`,
            title: `${t(BLOCK_LABELS[b.kind] ?? b.kind)}${b.label ? ` · ${b.label}` : ''}`,
            start: b.starts_at,
            end: b.ends_at,
            display: 'background',
            classNames: ['gd-block'],
            extendedProps: { kind: 'block', block: b },
        }));

        return [...appts, ...blocks];
    };

    const openCreate = (start?: Date, end?: Date) => {
        const type =
            types.find((x) => x.id === form.appointment_type_id) ?? types[0];
        const s = start ?? new Date(Math.ceil(Date.now() / 900000) * 900000);
        const e =
            end && end.getTime() - s.getTime() > 5 * 60000
                ? end
                : new Date(
                      s.getTime() + (type?.duration_minutes ?? 20) * 60000,
                  );
        setForm((f) => ({
            ...f,
            doctor_id: doctorId || f.doctor_id || doctors[0]?.id,
            starts_at: toLocalInput(s),
            ends_at: toLocalInput(e),
            reason: '',
            notes: '',
        }));
        setPatient(null);
        setConflict(null);
        setErrors({});
        setCreateOpen(true);
    };

    const onSelect = (arg: DateSelectArg) => {
        if (!writable) {
            return;
        }
        openCreate(arg.start, arg.allDay ? undefined : arg.end);
        calendar.current?.getApi().unselect();
    };

    const onTypeChange = (id: number) => {
        const type = types.find((x) => x.id === id);
        setForm((f) => ({
            ...f,
            appointment_type_id: id,
            ends_at:
                f.starts_at && type
                    ? toLocalInput(
                          new Date(
                              new Date(f.starts_at).getTime() +
                                  type.duration_minutes * 60000,
                          ),
                      )
                    : f.ends_at,
        }));
    };

    const findNextSlot = async () => {
        const res = await getJson<{
            starts_at: string | null;
            ends_at: string | null;
        }>(
            `/agenda/next-slot${qs({ doctor_id: form.doctor_id, appointment_type_id: form.appointment_type_id })}`,
        );
        if (!res.starts_at) {
            toast.error(
                t('Aucun créneau libre trouvé dans les 30 prochains jours.'),
            );

            return;
        }
        setForm((f) => ({
            ...f,
            starts_at: toLocalInput(new Date(res.starts_at!)),
            ends_at: toLocalInput(new Date(res.ends_at!)),
        }));
    };

    const save = async (force = false) => {
        if (!patient) {
            setErrors({ patient_id: t('Choisissez un patient.') });

            return;
        }
        try {
            await postJson('/appointments', {
                ...form,
                patient_id: patient.id,
                starts_at: new Date(form.starts_at).toISOString(),
                ends_at: new Date(form.ends_at).toISOString(),
                force,
            });
            toast.success(
                force
                    ? t('Rendez-vous enregistré en surbooking.')
                    : t('Rendez-vous enregistré.'),
            );
            setCreateOpen(false);
            refetch();
        } catch (e) {
            if (e instanceof HttpError && e.data.errors?.conflict) {
                setConflict(e.data.errors.conflict[0]);
            } else if (e instanceof HttpError && e.data.errors) {
                setErrors(
                    Object.fromEntries(
                        Object.entries(e.data.errors).map(([k, v]) => [
                            k,
                            v[0],
                        ]),
                    ),
                );
            } else {
                toast.error(String(e));
            }
        }
    };

    /** AG-04: drag and drop, with optional forced overbooking. */
    const onMove = async (arg: EventDropArg | EventResizeDoneArg) => {
        const appt = arg.event.extendedProps.appointment as AppointmentEvent;
        const body = {
            starts_at: arg.event.start!.toISOString(),
            ends_at: arg.event.end?.toISOString(),
        };
        try {
            await http('PUT', `/appointments/${appt.id}`, body);
            toast.success(
                t(
                    'Rendez-vous déplacé. Pensez à prévenir le patient : :phone',
                    { phone: appt.patient?.phone ?? '—' },
                ),
            );
            refetch();
        } catch (e) {
            if (
                e instanceof HttpError &&
                e.data.errors?.conflict &&
                window.confirm(
                    `${e.data.errors.conflict[0]}\n\n${t('Forcer le surbooking ?')}`,
                )
            ) {
                await http('PUT', `/appointments/${appt.id}`, {
                    ...body,
                    force: true,
                });
                refetch();

                return;
            }
            arg.revert();
            if (e instanceof HttpError) {
                toast.error(e.firstError());
            }
        }
    };

    const renderEvent = (arg: EventContentArg) => {
        if (arg.event.display === 'background') {
            return <div className="gd-block-label">{arg.event.title}</div>;
        }
        const a = arg.event.extendedProps.appointment as AppointmentEvent;
        const color = arg.event.extendedProps.color as string;
        const minutes =
            arg.event.start && arg.event.end
                ? (arg.event.end.getTime() - arg.event.start.getTime()) / 60000
                : 30;
        const compact = arg.view.type !== 'dayGridMonth' && minutes <= 20;
        const showDoctor = !doctorId && doctors.length > 1;

        return (
            <div className="gd-card" style={{ ['--ev' as string]: color }}>
                <div
                    className={
                        compact
                            ? 'flex min-w-0 items-center gap-1.5'
                            : 'min-w-0'
                    }
                >
                    <div className="gd-card-time">
                        {arg.timeText}
                        {a.status === 'arrived' || a.status === 'waiting' ? (
                            <span className="gd-dot" title={t('Arrivé')} />
                        ) : null}
                    </div>
                    <div className="gd-card-name">
                        {a.is_urgent && (
                            <Siren
                                className="me-1 inline size-3 text-red-600"
                                aria-label={t('Urgence')}
                            />
                        )}
                        {a.patient?.full_name ?? '—'}
                    </div>
                    {!compact && (
                        <div className="gd-card-meta">
                            {[
                                a.type?.name ? t(a.type.name) : null,
                                showDoctor ? a.doctor : null,
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                        </div>
                    )}
                </div>
                {showDoctor && (
                    <span
                        className="gd-card-doc"
                        style={{
                            background: arg.event.extendedProps
                                .doctorColor as string,
                        }}
                        title={a.doctor ?? ''}
                    />
                )}
            </div>
        );
    };

    const onClick = (arg: EventClickArg) => {
        if (arg.event.extendedProps.kind === 'appointment') {
            setSelected(
                arg.event.extendedProps.appointment as AppointmentEvent,
            );
            setCancelReason('');
        }
    };

    const changeStatus = async (status: string) => {
        if (!selected) {
            return;
        }
        try {
            const res = await postJson<{ appointment: AppointmentEvent }>(
                `/appointments/${selected.id}/status`,
                { status, cancel_reason: cancelReason || null },
            );
            setSelected(res.appointment);
            refetch();
        } catch (e) {
            if (e instanceof HttpError) {
                toast.error(e.firstError());
            }
        }
    };

    const saveBlock = async () => {
        try {
            await postJson('/agenda/blocks', {
                ...block,
                doctor_id: block.doctor_id || null,
                starts_at: new Date(block.starts_at).toISOString(),
                ends_at: new Date(block.ends_at).toISOString(),
            });
            setBlockOpen(false);
            refetch();
        } catch (e) {
            if (e instanceof HttpError) {
                toast.error(e.firstError());
            }
        }
    };

    const printUrl = () => {
        const date = calendar.current?.getApi().getDate() ?? new Date();

        return `/agenda/print${qs({ date: toLocalInput(date).slice(0, 10), doctor_id: doctorId })}`;
    };

    return (
        <>
            <Head title={t('Agenda')} />
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title={t('Agenda')}
                    actions={
                        <>
                            <NativeSelect
                                value={doctorId}
                                onChange={(e) => {
                                    setDoctorId(
                                        e.target.value
                                            ? Number(e.target.value)
                                            : '',
                                    );
                                    setTimeout(refetch);
                                }}
                                className="w-52"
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
                            <Button variant="outline" asChild>
                                <a
                                    href={printUrl()}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <Printer className="size-4" />{' '}
                                    {t('Imprimer')}
                                </a>
                            </Button>
                            {writable && (
                                <>
                                    <Button
                                        variant="outline"
                                        onClick={() => {
                                            const now = new Date();
                                            setBlock({
                                                doctor_id: doctorId,
                                                kind: 'conge',
                                                label: '',
                                                starts_at: toLocalInput(now),
                                                ends_at: toLocalInput(
                                                    new Date(
                                                        now.getTime() + 3600000,
                                                    ),
                                                ),
                                            });
                                            setBlockOpen(true);
                                        }}
                                    >
                                        <Ban className="size-4" />{' '}
                                        {t('Bloquer une plage')}
                                    </Button>
                                    <Button onClick={() => openCreate()}>
                                        <Plus className="size-4" />{' '}
                                        {t('Nouveau rendez-vous')}
                                    </Button>
                                </>
                            )}
                        </>
                    }
                />
                {!doctorId && doctors.length > 1 && (
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                        {doctors.map((d) => (
                            <span
                                key={d.id}
                                className="flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1"
                            >
                                <span
                                    className="size-2.5 rounded-full"
                                    style={{ background: d.color ?? '#54607a' }}
                                />
                                {d.name}
                            </span>
                        ))}
                    </div>
                )}
                <div className="gd-cal rounded-xl border bg-card p-3 shadow-xs md:p-4">
                    <FullCalendar
                        ref={calendar}
                        plugins={[
                            timeGridPlugin,
                            dayGridPlugin,
                            interactionPlugin,
                        ]}
                        initialView="timeGridDay"
                        headerToolbar={{
                            left: 'prev,next today',
                            center: 'title',
                            right: 'timeGridDay,timeGridWeek,dayGridMonth',
                        }}
                        locale={locale === 'ar' ? arLocale : frLocale}
                        direction={dir}
                        timeZone="local"
                        firstDay={1}
                        slotMinTime="07:00:00"
                        slotMaxTime="21:00:00"
                        slotDuration="00:15:00"
                        allDaySlot={false}
                        nowIndicator
                        height="auto"
                        businessHours={businessHours}
                        selectable={writable}
                        selectMirror
                        select={onSelect}
                        editable={writable}
                        eventDrop={onMove}
                        eventResize={onMove}
                        eventClick={onClick}
                        eventContent={renderEvent}
                        dayHeaderFormat={{ weekday: 'short', day: 'numeric' }}
                        slotEventOverlap={false}
                        expandRows
                        events={fetchEvents}
                        eventTimeFormat={{
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                        }}
                        slotLabelFormat={{
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                        }}
                    />
                </div>
            </div>

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogContent className="sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>{t('Nouveau rendez-vous')}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <Field
                            label={t('Patient')}
                            error={errors.patient_id}
                            required
                        >
                            <PatientPicker
                                value={patient}
                                onChange={setPatient}
                                autoFocus
                                onCreate={(term) => {
                                    setQuickTerm(term);
                                    setQuickOpen(true);
                                }}
                            />
                        </Field>
                        {patient && (patient.no_show_count ?? 0) >= 3 && (
                            <div className="flex items-center gap-2 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800">
                                <AlertTriangle className="size-4" />{' '}
                                {t(
                                    'Ce patient a été absent :n fois en 12 mois.',
                                    { n: patient.no_show_count ?? 0 },
                                )}
                            </div>
                        )}
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label={t('Médecin')} required>
                                <NativeSelect
                                    value={form.doctor_id}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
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
                            <Field label={t('Type')}>
                                <NativeSelect
                                    value={form.appointment_type_id}
                                    onChange={(e) =>
                                        onTypeChange(Number(e.target.value))
                                    }
                                >
                                    {types.map((ty) => (
                                        <option key={ty.id} value={ty.id}>
                                            {ty.name} ({ty.duration_minutes}{' '}
                                            min)
                                        </option>
                                    ))}
                                </NativeSelect>
                            </Field>
                            <Field
                                label={t('Début')}
                                error={errors.starts_at}
                                required
                            >
                                <Input
                                    type="datetime-local"
                                    step={300}
                                    value={form.starts_at}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            starts_at: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                            <Field label={t('Fin')} error={errors.ends_at}>
                                <Input
                                    type="datetime-local"
                                    step={300}
                                    value={form.ends_at}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            ends_at: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                        </div>
                        <button
                            type="button"
                            className="justify-self-start text-sm text-primary underline"
                            onClick={findNextSlot}
                        >
                            {t('Trouver le prochain créneau libre')}
                        </button>
                        <Field label={t('Motif')}>
                            <Input
                                value={form.reason}
                                onChange={(e) =>
                                    setForm({ ...form, reason: e.target.value })
                                }
                            />
                        </Field>
                        <Field label={t("Note pour l'accueil")}>
                            <Textarea
                                rows={2}
                                value={form.notes}
                                onChange={(e) =>
                                    setForm({ ...form, notes: e.target.value })
                                }
                            />
                        </Field>
                        {conflict && (
                            <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-100">
                                <p>{conflict}</p>
                                <p className="mt-1">
                                    {t(
                                        'Vous pouvez forcer un surbooking : il sera signalé en couleur et tracé.',
                                    )}
                                </p>
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setCreateOpen(false)}
                        >
                            {t('Annuler')}
                        </Button>
                        {conflict ? (
                            <Button
                                variant="destructive"
                                onClick={() => save(true)}
                            >
                                {t('Forcer le surbooking')}
                            </Button>
                        ) : (
                            <Button onClick={() => save(false)}>
                                {t('Enregistrer')}
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <QuickPatientDialog
                open={quickOpen}
                onOpenChange={setQuickOpen}
                initialTerm={quickTerm}
                onCreated={(p) => setPatient(p)}
            />

            <Dialog
                open={selected !== null}
                onOpenChange={(o) => !o && setSelected(null)}
            >
                <DialogContent>
                    {selected && (
                        <>
                            <DialogHeader>
                                <DialogTitle>
                                    {selected.patient?.full_name ?? '—'}
                                </DialogTitle>
                            </DialogHeader>
                            <div className="grid gap-2 text-sm">
                                <div className="flex items-center gap-2">
                                    <StatusPill
                                        status={selected.status}
                                        label={t(
                                            STATUS_LABELS[selected.status],
                                        )}
                                    />
                                    {selected.forced_overbooking && (
                                        <span className="text-xs text-red-600">
                                            {t('Surbooking')}
                                        </span>
                                    )}
                                    {selected.is_urgent && (
                                        <span className="text-xs font-semibold text-red-600">
                                            {t('Urgence')}
                                        </span>
                                    )}
                                    {selected.source === 'online' && (
                                        <span className="rounded bg-sky-100 px-1.5 text-xs text-sky-800">
                                            {t('Pris en ligne')}
                                        </span>
                                    )}
                                </div>
                                <div>
                                    {formatDateTime(selected.starts_at, tz)} –{' '}
                                    {formatTime(selected.ends_at, tz)} ·{' '}
                                    {selected.doctor}
                                </div>
                                <div className="text-muted-foreground">
                                    {selected.type?.name}{' '}
                                    {selected.reason
                                        ? `· ${selected.reason}`
                                        : ''}
                                </div>
                                {selected.patient && (
                                    <div>
                                        {t('Téléphone')} :{' '}
                                        <a
                                            className="text-primary"
                                            href={`tel:${selected.patient.phone}`}
                                            dir="ltr"
                                        >
                                            {selected.patient.phone ?? '—'}
                                        </a>{' '}
                                        ·{' '}
                                        <Link
                                            className="text-primary underline"
                                            href={`/patients/${selected.patient.id}`}
                                        >
                                            {t('Ouvrir le dossier')}
                                        </Link>
                                    </div>
                                )}
                                {selected.notes && (
                                    <div className="rounded bg-muted p-2">
                                        {selected.notes}
                                    </div>
                                )}
                            </div>
                            {writable &&
                                selected.allowed_transitions.length > 0 && (
                                    <div className="grid gap-2">
                                        {selected.allowed_transitions.includes(
                                            'cancelled',
                                        ) && (
                                            <Input
                                                placeholder={t(
                                                    "Motif d'annulation (facultatif)",
                                                )}
                                                value={cancelReason}
                                                onChange={(e) =>
                                                    setCancelReason(
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        )}
                                        <div className="flex flex-wrap gap-2">
                                            {selected.allowed_transitions
                                                .filter(
                                                    (s) =>
                                                        s !== 'in_consultation',
                                                )
                                                .map((s) => (
                                                    <Button
                                                        key={s}
                                                        size="sm"
                                                        variant={
                                                            s === 'cancelled' ||
                                                            s === 'no_show'
                                                                ? 'outline'
                                                                : 'default'
                                                        }
                                                        onClick={() =>
                                                            changeStatus(s)
                                                        }
                                                    >
                                                        {s === 'arrived'
                                                            ? t(
                                                                  'Marquer arrivé',
                                                              )
                                                            : s === 'confirmed'
                                                              ? t('Confirmer')
                                                              : s ===
                                                                  'cancelled'
                                                                ? t(
                                                                      'Annuler le rendez-vous',
                                                                  )
                                                                : s ===
                                                                    'no_show'
                                                                  ? t(
                                                                        'Marquer absent',
                                                                    )
                                                                  : s ===
                                                                      'planned'
                                                                    ? t(
                                                                          'Remettre planifié',
                                                                      )
                                                                    : t(
                                                                          STATUS_LABELS[
                                                                              s
                                                                          ],
                                                                      )}
                                                    </Button>
                                                ))}
                                        </div>
                                    </div>
                                )}
                        </>
                    )}
                </DialogContent>
            </Dialog>

            <Dialog open={blockOpen} onOpenChange={setBlockOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('Bloquer une plage')}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Médecin')}>
                            <NativeSelect
                                value={block.doctor_id}
                                onChange={(e) =>
                                    setBlock({
                                        ...block,
                                        doctor_id: e.target.value
                                            ? Number(e.target.value)
                                            : '',
                                    })
                                }
                            >
                                <option value="">{t('Tout le cabinet')}</option>
                                {doctors.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.name}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        <Field label={t('Type')}>
                            <NativeSelect
                                value={block.kind}
                                onChange={(e) =>
                                    setBlock({ ...block, kind: e.target.value })
                                }
                            >
                                {blockKinds.map((k) => (
                                    <option key={k} value={k}>
                                        {t(BLOCK_LABELS[k] ?? k)}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        <Field label={t('Début')}>
                            <Input
                                type="datetime-local"
                                value={block.starts_at}
                                onChange={(e) =>
                                    setBlock({
                                        ...block,
                                        starts_at: e.target.value,
                                    })
                                }
                            />
                        </Field>
                        <Field label={t('Fin')}>
                            <Input
                                type="datetime-local"
                                value={block.ends_at}
                                onChange={(e) =>
                                    setBlock({
                                        ...block,
                                        ends_at: e.target.value,
                                    })
                                }
                            />
                        </Field>
                        <Field label={t('Libellé')} className="sm:col-span-2">
                            <Input
                                value={block.label}
                                onChange={(e) =>
                                    setBlock({
                                        ...block,
                                        label: e.target.value,
                                    })
                                }
                            />
                        </Field>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setBlockOpen(false)}
                        >
                            {t('Annuler')}
                        </Button>
                        <Button onClick={saveBlock}>{t('Bloquer')}</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

AgendaIndex.layout = { breadcrumbs: [{ title: 'Agenda', href: '/agenda' }] };
