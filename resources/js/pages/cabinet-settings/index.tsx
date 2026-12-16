import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    CheckCircle2,
    Download,
    Plus,
    ShieldAlert,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { BrandingForm } from '@/components/gesdoc/branding-form';
import {
    Empty,
    Field,
    NativeSelect,
    PageHeader,
    Panel,
    Textarea,
} from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDateTime, money, toCents, useTimezone } from '@/lib/format';
import { useT } from '@/lib/i18n';
import type { Paginated } from '@/types/gesdoc';

type Tab =
    | 'cabinet'
    | 'equipe'
    | 'horaires'
    | 'actes'
    | 'modeles'
    | 'journal'
    | 'export';
type Props = {
    tab: Tab;
    canWrite: boolean;
    canManageUsers: boolean;
    canExport: boolean;
    canAudit: boolean;
    [key: string]: any;
};

const TABS: [Tab, string, (p: Props) => boolean][] = [
    ['cabinet', 'Cabinet', () => true],
    ['equipe', 'Équipe et droits', () => true],
    ['horaires', 'Horaires et types de RDV', () => true],
    ['actes', 'Actes et tarifs', () => true],
    ['modeles', 'Modèles de documents', () => true],
    ['journal', "Journal d'audit", (p) => p.canAudit],
    ['export', 'Export des données', (p) => p.canExport],
];

export default function CabinetSettings(props: Props) {
    const t = useT();

    return (
        <>
            <Head title={t('Paramètres')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader title={t('Paramètres du cabinet')} />
                <div className="flex flex-wrap gap-1 border-b">
                    {TABS.filter(([, , show]) => show(props)).map(
                        ([key, label]) => (
                            <Link
                                key={key}
                                href={`/parametres/${key}`}
                                className={`-mb-px border-b-2 px-3 py-2 text-sm ${props.tab === key ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                            >
                                {t(label)}
                            </Link>
                        ),
                    )}
                </div>
                {props.tab === 'cabinet' && <CabinetTab {...props} />}
                {props.tab === 'equipe' && <TeamTab {...props} />}
                {props.tab === 'horaires' && <ScheduleTab {...props} />}
                {props.tab === 'actes' && <ActsTab {...props} />}
                {props.tab === 'modeles' && <TemplatesTab {...props} />}
                {props.tab === 'journal' && <AuditTab {...props} />}
                {props.tab === 'export' && <ExportTab />}
            </div>
        </>
    );
}

function CabinetTab(props: Props) {
    return (
        <div className="flex flex-col gap-4">
            <CabinetForm {...props} />
            <BrandingForm branding={props.branding} canWrite={props.canWrite} />
        </div>
    );
}

function CabinetForm({ cabinet, settings, canWrite }: Props) {
    const t = useT();
    const form = useForm({
        name: cabinet.name ?? '',
        specialty: cabinet.specialty ?? '',
        address: cabinet.address ?? '',
        city: cabinet.city ?? '',
        phone: cabinet.phone ?? '',
        email: cabinet.email ?? '',
        inpe: cabinet.inpe ?? '',
        ordre_number: cabinet.ordre_number ?? '',
        ice: cabinet.ice ?? '',
        tax_id: cabinet.tax_id ?? '',
        locale: cabinet.locale ?? 'fr',
        settings: {
            no_show_threshold: settings.no_show_threshold,
            session_timeout_minutes: settings.session_timeout_minutes,
            consultation_edit_hours: settings.consultation_edit_hours,
            collaborators_see_all_patients: Boolean(
                settings.collaborators_see_all_patients,
            ),
            assistant_discount_cap_cents: settings.assistant_discount_cap_cents,
            vat_mode: settings.vat_mode,
            vaccine_booster_days: settings.vaccine_booster_days,
            opening_time: settings.opening_time,
            closing_time: settings.closing_time,
        },
    });
    const { data, setData, errors } = form;
    const s = (k: keyof typeof data.settings, v: unknown) =>
        setData('settings', { ...data.settings, [k]: v });
    const field = (
        k:
            | 'name'
            | 'specialty'
            | 'address'
            | 'city'
            | 'phone'
            | 'email'
            | 'inpe'
            | 'ordre_number'
            | 'ice'
            | 'tax_id',
        label: string,
    ) => (
        <Field label={t(label)} error={errors[k]}>
            <Input
                disabled={!canWrite}
                value={data[k]}
                onChange={(e) => setData(k, e.target.value)}
            />
        </Field>
    );

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                form.put('/parametres/cabinet', { preserveScroll: true });
            }}
            className="grid gap-4 lg:grid-cols-2"
        >
            <Panel title={t('Identité du cabinet (en-tête des documents)')}>
                <div className="grid gap-3 sm:grid-cols-2">
                    {field('name', 'Nom du cabinet')}
                    {field('specialty', 'Spécialité')}
                    {field('address', 'Adresse')}
                    {field('city', 'Ville')}
                    {field('phone', 'Téléphone')}
                    {field('email', 'E-mail')}
                    {field('inpe', 'INPE')}
                    {field('ordre_number', "N° d'inscription à l'Ordre")}
                    {field('ice', 'ICE')}
                    {field('tax_id', 'Identifiant fiscal')}
                    <Field label={t('Langue par défaut des documents')}>
                        <NativeSelect
                            disabled={!canWrite}
                            value={data.locale}
                            onChange={(e) => setData('locale', e.target.value)}
                        >
                            <option value="fr">Français</option>
                            <option value="ar">العربية</option>
                        </NativeSelect>
                    </Field>
                </div>
            </Panel>
            <Panel title={t('Règles de fonctionnement')}>
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t("Heure d'ouverture")}>
                        <Input
                            type="time"
                            disabled={!canWrite}
                            value={data.settings.opening_time}
                            onChange={(e) => s('opening_time', e.target.value)}
                        />
                    </Field>
                    <Field label={t('Heure de fermeture')}>
                        <Input
                            type="time"
                            disabled={!canWrite}
                            value={data.settings.closing_time}
                            onChange={(e) => s('closing_time', e.target.value)}
                        />
                    </Field>
                    <Field label={t("Seuil d'alerte absences (12 mois)")}>
                        <Input
                            type="number"
                            min={1}
                            disabled={!canWrite}
                            value={data.settings.no_show_threshold}
                            onChange={(e) =>
                                s('no_show_threshold', Number(e.target.value))
                            }
                        />
                    </Field>
                    <Field
                        label={t('Déconnexion après inactivité (min)')}
                        error={
                            errors['settings.session_timeout_minutes' as never]
                        }
                    >
                        <Input
                            type="number"
                            min={15}
                            max={60}
                            disabled={!canWrite}
                            value={data.settings.session_timeout_minutes}
                            onChange={(e) =>
                                s(
                                    'session_timeout_minutes',
                                    Number(e.target.value),
                                )
                            }
                        />
                    </Field>
                    <Field
                        label={t('Consultation modifiable pendant (heures)')}
                    >
                        <Input
                            type="number"
                            min={1}
                            max={72}
                            disabled={!canWrite}
                            value={data.settings.consultation_edit_hours}
                            onChange={(e) =>
                                s(
                                    'consultation_edit_hours',
                                    Number(e.target.value),
                                )
                            }
                        />
                    </Field>
                    <Field label={t("Remise max. de l'assistante (MAD)")}>
                        <Input
                            type="number"
                            min={0}
                            step="1"
                            disabled={!canWrite}
                            value={
                                data.settings.assistant_discount_cap_cents / 100
                            }
                            onChange={(e) =>
                                s(
                                    'assistant_discount_cap_cents',
                                    toCents(e.target.value),
                                )
                            }
                        />
                    </Field>
                    <Field label={t('Rappel vaccinal par défaut (jours)')}>
                        <Input
                            type="number"
                            min={7}
                            disabled={!canWrite}
                            value={data.settings.vaccine_booster_days}
                            onChange={(e) =>
                                s(
                                    'vaccine_booster_days',
                                    Number(e.target.value),
                                )
                            }
                        />
                    </Field>
                    <Field label={t('TVA')}>
                        <NativeSelect
                            disabled={!canWrite}
                            value={data.settings.vat_mode}
                            onChange={(e) => s('vat_mode', e.target.value)}
                        >
                            <option value="exempt">
                                {t('Actes médicaux exonérés')}
                            </option>
                            <option value="standard">
                                {t('TVA applicable')}
                            </option>
                        </NativeSelect>
                    </Field>
                    <label className="flex items-center gap-2 text-sm sm:col-span-2">
                        <input
                            type="checkbox"
                            disabled={!canWrite}
                            checked={
                                data.settings.collaborators_see_all_patients
                            }
                            onChange={(e) =>
                                s(
                                    'collaborators_see_all_patients',
                                    e.target.checked,
                                )
                            }
                        />
                        {t(
                            'Les médecins collaborateurs voient tous les patients du cabinet',
                        )}
                    </label>
                </div>
            </Panel>
            {canWrite && (
                <div className="lg:col-span-2">
                    <Button type="submit" disabled={form.processing}>
                        {t('Enregistrer')}
                    </Button>
                </div>
            )}
        </form>
    );
}

function TeamTab({ members, roles, canManageUsers, seats }: Props) {
    const t = useT();
    const tz = useTimezone();
    const invite = useForm({
        name: '',
        email: '',
        phone: '',
        title: '',
        role: 'assistante',
        specialty: '',
        inpe: '',
        ordre_number: '',
    });
    const isDoctor =
        invite.data.role === 'titulaire' ||
        invite.data.role === 'collaborateur';
    const update = (id: number, data: Record<string, unknown>) =>
        router.put(`/parametres/equipe/${id}`, data as never, {
            preserveScroll: true,
        });

    return (
        <div className="grid gap-4">
            <Panel
                title={t('Membres du cabinet')}
                actions={
                    seats && (
                        <span
                            className={`text-sm ${seats.max !== null && seats.used >= seats.max ? 'font-medium text-amber-700' : 'text-muted-foreground'}`}
                        >
                            {seats.max === null
                                ? t(':n comptes actifs', { n: seats.used })
                                : t(':n / :max comptes actifs (abonnement)', {
                                      n: seats.used,
                                      max: seats.max,
                                  })}
                        </span>
                    )
                }
            >
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="text-xs text-muted-foreground">
                            <tr className="border-b">
                                <th className="py-2 text-start font-medium">
                                    {t('Nom')}
                                </th>
                                <th className="py-2 text-start font-medium">
                                    {t('Rôle')}
                                </th>
                                <th className="py-2 text-start font-medium">
                                    {t('Actif')}
                                </th>
                                <th className="py-2 text-start font-medium">
                                    {t('Hors ligne')}
                                </th>
                                <th className="py-2 text-start font-medium">
                                    {t('Double authentification')}
                                </th>
                                <th className="py-2 text-start font-medium">
                                    {t('Accès médical temporaire')}
                                </th>
                                <th className="py-2 text-start font-medium">
                                    {t('Couleur agenda')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {(members as any[]).map((m) => (
                                <tr
                                    key={m.id}
                                    className="border-b last:border-0"
                                >
                                    <td className="py-2">
                                        <div className="font-medium">
                                            {m.title ? `${m.title} ` : ''}
                                            {m.name}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {m.email}
                                        </div>
                                    </td>
                                    <td className="py-2">
                                        {canManageUsers && !m.is_me ? (
                                            <NativeSelect
                                                className="w-44"
                                                value={m.role}
                                                onChange={(e) =>
                                                    update(m.id, {
                                                        role: e.target.value,
                                                    })
                                                }
                                            >
                                                {(roles as any[]).map((r) => (
                                                    <option
                                                        key={r.value}
                                                        value={r.value}
                                                    >
                                                        {t(r.label)}
                                                    </option>
                                                ))}
                                            </NativeSelect>
                                        ) : (
                                            t(m.role_label)
                                        )}
                                    </td>
                                    <td className="py-2">
                                        <input
                                            type="checkbox"
                                            disabled={
                                                !canManageUsers || m.is_me
                                            }
                                            checked={m.is_active}
                                            onChange={(e) =>
                                                update(m.id, {
                                                    is_active: e.target.checked,
                                                })
                                            }
                                        />
                                    </td>
                                    <td className="py-2">
                                        <input
                                            type="checkbox"
                                            disabled={!canManageUsers}
                                            checked={m.offline_allowed}
                                            onChange={(e) =>
                                                update(m.id, {
                                                    offline_allowed:
                                                        e.target.checked,
                                                })
                                            }
                                        />
                                    </td>
                                    <td className="py-2">
                                        {m.two_factor ? (
                                            <CheckCircle2 className="size-4 text-emerald-600" />
                                        ) : (
                                            <span className="text-xs text-amber-700">
                                                {t('Non activée')}
                                            </span>
                                        )}
                                    </td>
                                    <td className="py-2">
                                        {m.role === 'assistante' &&
                                        canManageUsers ? (
                                            <div className="flex items-center gap-2">
                                                <NativeSelect
                                                    className="w-36"
                                                    value=""
                                                    onChange={(e) =>
                                                        e.target.value !== '' &&
                                                        update(m.id, {
                                                            clinical_access_hours:
                                                                Number(
                                                                    e.target
                                                                        .value,
                                                                ),
                                                        })
                                                    }
                                                >
                                                    <option value="">
                                                        {m.clinical_access_until
                                                            ? t("jusqu'au :d", {
                                                                  d: formatDateTime(
                                                                      m.clinical_access_until,
                                                                      tz,
                                                                  ),
                                                              })
                                                            : t('Aucun')}
                                                    </option>
                                                    <option value="8">
                                                        {t('8 heures')}
                                                    </option>
                                                    <option value="24">
                                                        {t('24 heures')}
                                                    </option>
                                                    <option value="168">
                                                        {t('7 jours')}
                                                    </option>
                                                    <option value="0">
                                                        {t('Retirer')}
                                                    </option>
                                                </NativeSelect>
                                            </div>
                                        ) : (
                                            '—'
                                        )}
                                    </td>
                                    <td className="py-2">
                                        {(m.role === 'titulaire' ||
                                            m.role === 'collaborateur') && (
                                            <input
                                                type="color"
                                                disabled={!canManageUsers}
                                                value={m.color ?? '#2563eb'}
                                                onChange={(e) =>
                                                    update(m.id, {
                                                        color: e.target.value,
                                                    })
                                                }
                                            />
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                    {t(
                        "L'accès médical temporaire permet à l'assistante de consulter le dossier médical pendant une durée limitée, à la demande du médecin. Chaque accès est tracé.",
                    )}
                </p>
            </Panel>
            {canManageUsers && (
                <Panel title={t('Inviter un membre')}>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            invite.post('/parametres/equipe', {
                                preserveScroll: true,
                                onSuccess: () => invite.reset(),
                            });
                        }}
                        className="grid gap-3 sm:grid-cols-4"
                    >
                        <Field
                            label={t('Nom complet')}
                            error={invite.errors.name}
                            required
                        >
                            <Input
                                value={invite.data.name}
                                onChange={(e) =>
                                    invite.setData('name', e.target.value)
                                }
                            />
                        </Field>
                        <Field
                            label={t('E-mail')}
                            error={invite.errors.email}
                            required
                        >
                            <Input
                                type="email"
                                value={invite.data.email}
                                onChange={(e) =>
                                    invite.setData('email', e.target.value)
                                }
                            />
                        </Field>
                        <Field label={t('Téléphone')}>
                            <Input
                                value={invite.data.phone}
                                onChange={(e) =>
                                    invite.setData('phone', e.target.value)
                                }
                            />
                        </Field>
                        <Field label={t('Rôle')}>
                            <NativeSelect
                                value={invite.data.role}
                                onChange={(e) =>
                                    invite.setData('role', e.target.value)
                                }
                            >
                                {(roles as any[]).map((r) => (
                                    <option key={r.value} value={r.value}>
                                        {t(r.label)}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        {isDoctor && (
                            <>
                                <Field label={t('Titre')}>
                                    <Input
                                        placeholder="Dr"
                                        value={invite.data.title}
                                        onChange={(e) =>
                                            invite.setData(
                                                'title',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field label={t('Spécialité')}>
                                    <Input
                                        value={invite.data.specialty}
                                        onChange={(e) =>
                                            invite.setData(
                                                'specialty',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field label={t('INPE')}>
                                    <Input
                                        value={invite.data.inpe}
                                        onChange={(e) =>
                                            invite.setData(
                                                'inpe',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field label={t("N° d'Ordre")}>
                                    <Input
                                        value={invite.data.ordre_number}
                                        onChange={(e) =>
                                            invite.setData(
                                                'ordre_number',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                            </>
                        )}
                        <div className="flex items-end sm:col-span-4">
                            <Button type="submit" disabled={invite.processing}>
                                <Plus className="size-4" />{' '}
                                {t("Envoyer l'invitation")}
                            </Button>
                            <span className="ms-3 text-xs text-muted-foreground">
                                {t(
                                    'La personne reçoit un lien pour choisir son mot de passe.',
                                )}
                            </span>
                        </div>
                    </form>
                </Panel>
            )}
        </div>
    );
}

const WEEKDAYS = [
    'Lundi',
    'Mardi',
    'Mercredi',
    'Jeudi',
    'Vendredi',
    'Samedi',
    'Dimanche',
];

function ScheduleTab({ doctors, schedules, types, canWrite }: Props) {
    const t = useT();
    const [doctorId, setDoctorId] = useState<number>(doctors[0]?.id ?? 0);
    const initialSlots = (id: number) =>
        (schedules as any[])
            .filter((s) => s.doctor_id === id)
            .map((s) => ({
                weekday: s.weekday,
                starts_at: s.starts_at.slice(0, 5),
                ends_at: s.ends_at.slice(0, 5),
            }));
    const [slots, setSlots] = useState<
        { weekday: number; starts_at: string; ends_at: string }[]
    >(initialSlots(doctorId));
    const [type, setType] = useState({
        id: null as number | null,
        name: '',
        duration_minutes: 20,
        color: '#0f766e',
        active: true,
    });

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <Panel
                title={t('Horaires de consultation')}
                actions={
                    doctors.length > 1 && (
                        <NativeSelect
                            className="w-48"
                            value={doctorId}
                            onChange={(e) => {
                                const id = Number(e.target.value);
                                setDoctorId(id);
                                setSlots(initialSlots(id));
                            }}
                        >
                            {(doctors as any[]).map((d) => (
                                <option key={d.id} value={d.id}>
                                    {d.name}
                                </option>
                            ))}
                        </NativeSelect>
                    )
                }
            >
                <div className="grid gap-2">
                    {slots.length === 0 && (
                        <Empty>
                            {t(
                                "Aucune plage : les horaires du cabinet s'appliquent.",
                            )}
                        </Empty>
                    )}
                    {slots.map((s, i) => (
                        <div
                            key={i}
                            className="grid grid-cols-[1fr_110px_110px_auto] gap-2"
                        >
                            <NativeSelect
                                disabled={!canWrite}
                                value={s.weekday}
                                onChange={(e) =>
                                    setSlots(
                                        slots.map((x, j) =>
                                            j === i
                                                ? {
                                                      ...x,
                                                      weekday: Number(
                                                          e.target.value,
                                                      ),
                                                  }
                                                : x,
                                        ),
                                    )
                                }
                            >
                                {WEEKDAYS.map((d, k) => (
                                    <option key={d} value={k + 1}>
                                        {t(d)}
                                    </option>
                                ))}
                            </NativeSelect>
                            <Input
                                type="time"
                                disabled={!canWrite}
                                value={s.starts_at}
                                onChange={(e) =>
                                    setSlots(
                                        slots.map((x, j) =>
                                            j === i
                                                ? {
                                                      ...x,
                                                      starts_at: e.target.value,
                                                  }
                                                : x,
                                        ),
                                    )
                                }
                            />
                            <Input
                                type="time"
                                disabled={!canWrite}
                                value={s.ends_at}
                                onChange={(e) =>
                                    setSlots(
                                        slots.map((x, j) =>
                                            j === i
                                                ? {
                                                      ...x,
                                                      ends_at: e.target.value,
                                                  }
                                                : x,
                                        ),
                                    )
                                }
                            />
                            {canWrite && (
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() =>
                                        setSlots(
                                            slots.filter((_, j) => j !== i),
                                        )
                                    }
                                >
                                    <Trash2 className="size-4" />
                                </Button>
                            )}
                        </div>
                    ))}
                    {canWrite && (
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                onClick={() =>
                                    setSlots([
                                        ...slots,
                                        {
                                            weekday: 1,
                                            starts_at: '09:00',
                                            ends_at: '13:00',
                                        },
                                    ])
                                }
                            >
                                <Plus className="size-4" />{' '}
                                {t('Ajouter une plage')}
                            </Button>
                            <Button
                                onClick={() =>
                                    router.put(
                                        `/parametres/horaires/${doctorId}`,
                                        { slots } as never,
                                        { preserveScroll: true },
                                    )
                                }
                            >
                                {t('Enregistrer')}
                            </Button>
                        </div>
                    )}
                </div>
            </Panel>
            <Panel title={t('Types de rendez-vous')}>
                <ul className="mb-3 divide-y text-sm">
                    {(types as any[]).map((ty) => (
                        <li
                            key={ty.id}
                            className={`flex items-center gap-2 py-1.5 ${ty.active ? '' : 'opacity-50'}`}
                        >
                            <span
                                className="size-3 rounded-full"
                                style={{ background: ty.color }}
                            />
                            <span className="flex-1">{ty.name}</span>
                            <span className="text-muted-foreground">
                                {ty.duration_minutes} min
                            </span>
                            {canWrite && (
                                <button
                                    type="button"
                                    className="text-primary underline"
                                    onClick={() =>
                                        setType({
                                            id: ty.id,
                                            name: ty.name,
                                            duration_minutes:
                                                ty.duration_minutes,
                                            color: ty.color,
                                            active: ty.active,
                                        })
                                    }
                                >
                                    {t('Modifier')}
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
                {canWrite && (
                    <div className="grid grid-cols-[1fr_90px_60px] gap-2">
                        <Input
                            placeholder={t('Nom du type')}
                            value={type.name}
                            onChange={(e) =>
                                setType({ ...type, name: e.target.value })
                            }
                        />
                        <Input
                            type="number"
                            min={5}
                            value={type.duration_minutes}
                            onChange={(e) =>
                                setType({
                                    ...type,
                                    duration_minutes: Number(e.target.value),
                                })
                            }
                        />
                        <Input
                            type="color"
                            value={type.color}
                            onChange={(e) =>
                                setType({ ...type, color: e.target.value })
                            }
                        />
                        <label className="col-span-3 flex items-center gap-2 text-sm">
                            <input
                                type="checkbox"
                                checked={type.active}
                                onChange={(e) =>
                                    setType({
                                        ...type,
                                        active: e.target.checked,
                                    })
                                }
                            />{' '}
                            {t('Actif')}
                        </label>
                        <Button
                            className="col-span-3 justify-self-start"
                            disabled={!type.name}
                            onClick={() =>
                                router.post(
                                    '/parametres/types-rdv',
                                    type as never,
                                    {
                                        preserveScroll: true,
                                        onSuccess: () =>
                                            setType({
                                                id: null,
                                                name: '',
                                                duration_minutes: 20,
                                                color: '#0f766e',
                                                active: true,
                                            }),
                                    },
                                )
                            }
                        >
                            {type.id
                                ? t('Mettre à jour')
                                : t('Ajouter le type')}
                        </Button>
                    </div>
                )}
            </Panel>
        </div>
    );
}

function ActsTab({ acts, kinds, canWrite }: Props) {
    const t = useT();
    const empty = {
        id: null as number | null,
        code: '',
        label: '',
        kind: 'consultation',
        key_letter: '',
        price: '',
        min: '',
        max: '',
        active: true,
    };
    const [form, setForm] = useState(empty);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const KIND_LABELS: Record<string, string> = {
        consultation: 'Consultation',
        technique: 'Acte technique',
        vaccination: 'Vaccination',
        chirurgie: 'Petite chirurgie',
        produit: 'Produit fourni',
    };

    const save = () =>
        router.post(
            '/parametres/actes',
            {
                id: form.id,
                code: form.code,
                label: form.label,
                kind: form.kind,
                key_letter: form.key_letter || null,
                price_cents: toCents(form.price),
                min_price_cents: form.min ? toCents(form.min) : null,
                max_price_cents: form.max ? toCents(form.max) : null,
                active: form.active,
            } as never,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setForm(empty);
                    setErrors({});
                },
                onError: (e) => setErrors(e as Record<string, string>),
            },
        );

    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Panel title={t('Catalogue des actes')}>
                <table className="w-full text-sm">
                    <thead className="text-xs text-muted-foreground">
                        <tr className="border-b">
                            <th className="py-2 text-start font-medium">
                                {t('Code')}
                            </th>
                            <th className="py-2 text-start font-medium">
                                {t('Libellé')}
                            </th>
                            <th className="py-2 text-start font-medium">
                                {t('Type')}
                            </th>
                            <th className="py-2 text-end font-medium">
                                {t('Tarif')}
                            </th>
                            <th className="py-2 text-end font-medium">
                                {t('Fourchette')}
                            </th>
                            <th />
                        </tr>
                    </thead>
                    <tbody>
                        {(acts as any[]).map((a) => (
                            <tr
                                key={a.id}
                                className={`border-b last:border-0 ${a.active ? '' : 'opacity-50'}`}
                            >
                                <td className="py-1.5">{a.code}</td>
                                <td className="py-1.5">{a.label}</td>
                                <td className="py-1.5">
                                    {t(KIND_LABELS[a.kind] ?? a.kind)}
                                </td>
                                <td className="py-1.5 text-end tabular-nums">
                                    {money(a.price_cents)}
                                </td>
                                <td className="py-1.5 text-end text-xs text-muted-foreground tabular-nums">
                                    {a.min_price_cents !== null ||
                                    a.max_price_cents !== null
                                        ? `${money(a.min_price_cents ?? a.price_cents)} – ${money(a.max_price_cents ?? a.price_cents)}`
                                        : '—'}
                                </td>
                                <td className="py-1.5 text-end">
                                    {canWrite && (
                                        <button
                                            type="button"
                                            className="text-primary underline"
                                            onClick={() =>
                                                setForm({
                                                    id: a.id,
                                                    code: a.code,
                                                    label: a.label,
                                                    kind: a.kind,
                                                    key_letter:
                                                        a.key_letter ?? '',
                                                    price: String(
                                                        a.price_cents / 100,
                                                    ),
                                                    min:
                                                        a.min_price_cents !==
                                                        null
                                                            ? String(
                                                                  a.min_price_cents /
                                                                      100,
                                                              )
                                                            : '',
                                                    max:
                                                        a.max_price_cents !==
                                                        null
                                                            ? String(
                                                                  a.max_price_cents /
                                                                      100,
                                                              )
                                                            : '',
                                                    active: a.active,
                                                })
                                            }
                                        >
                                            {t('Modifier')}
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Panel>
            {canWrite && (
                <Panel
                    title={form.id ? t("Modifier l'acte") : t('Nouvel acte')}
                >
                    <div className="grid gap-3">
                        <div className="grid grid-cols-2 gap-3">
                            <Field
                                label={t('Code')}
                                error={errors.code}
                                required
                            >
                                <Input
                                    value={form.code}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            code: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                            <Field label={t('Lettre clé')}>
                                <Input
                                    value={form.key_letter}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            key_letter: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                        </div>
                        <Field
                            label={t('Libellé')}
                            error={errors.label}
                            required
                        >
                            <Input
                                value={form.label}
                                onChange={(e) =>
                                    setForm({ ...form, label: e.target.value })
                                }
                            />
                        </Field>
                        <Field label={t('Type')}>
                            <NativeSelect
                                value={form.kind}
                                onChange={(e) =>
                                    setForm({ ...form, kind: e.target.value })
                                }
                            >
                                {(kinds as string[]).map((k) => (
                                    <option key={k} value={k}>
                                        {t(KIND_LABELS[k] ?? k)}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        <div className="grid grid-cols-3 gap-3">
                            <Field
                                label={t('Tarif (MAD)')}
                                error={errors.price_cents}
                                required
                            >
                                <Input
                                    type="number"
                                    step="0.01"
                                    value={form.price}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            price: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                            <Field
                                label={t('Min.')}
                                error={errors.min_price_cents}
                            >
                                <Input
                                    type="number"
                                    step="0.01"
                                    value={form.min}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            min: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                            <Field
                                label={t('Max.')}
                                error={errors.max_price_cents}
                            >
                                <Input
                                    type="number"
                                    step="0.01"
                                    value={form.max}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            max: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                            <input
                                type="checkbox"
                                checked={form.active}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        active: e.target.checked,
                                    })
                                }
                            />{' '}
                            {t('Actif')}
                        </label>
                        <div className="flex gap-2">
                            <Button
                                onClick={save}
                                disabled={
                                    !form.code ||
                                    !form.label ||
                                    form.price === ''
                                }
                            >
                                {t('Enregistrer')}
                            </Button>
                            {form.id && (
                                <Button
                                    variant="outline"
                                    onClick={() => setForm(empty)}
                                >
                                    {t('Annuler')}
                                </Button>
                            )}
                        </div>
                    </div>
                </Panel>
            )}
        </div>
    );
}

function TemplatesTab({ templates, variables, types, canWrite }: Props) {
    const t = useT();
    const empty = {
        id: null as number | null,
        type: 'certificat',
        code: '',
        name: '',
        language: 'fr',
        body: '',
        requires_rest_days: false,
        active: true,
    };
    const [form, setForm] = useState(empty);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const TYPE_LABELS: Record<string, string> = {
        certificat: 'Certificat',
        lettre: "Lettre d'orientation",
        compte_rendu: 'Compte rendu',
    };

    return (
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
            <Panel title={t('Modèles')}>
                <ul className="divide-y text-sm">
                    {(templates as any[]).map((tpl) => (
                        <li
                            key={tpl.id}
                            className={`py-1.5 ${tpl.active ? '' : 'opacity-50'}`}
                        >
                            <button
                                type="button"
                                className="w-full text-start hover:underline"
                                onClick={() =>
                                    setForm({
                                        id: tpl.id,
                                        type: tpl.type,
                                        code: tpl.code,
                                        name: tpl.name,
                                        language: tpl.language,
                                        body: tpl.body,
                                        requires_rest_days:
                                            tpl.requires_rest_days,
                                        active: tpl.active,
                                    })
                                }
                            >
                                {tpl.name}{' '}
                                <span className="text-xs text-muted-foreground">
                                    {t(TYPE_LABELS[tpl.type] ?? tpl.type)} ·{' '}
                                    {tpl.language.toUpperCase()}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
                {canWrite && (
                    <Button
                        variant="outline"
                        className="mt-3"
                        onClick={() => setForm(empty)}
                    >
                        <Plus className="size-4" /> {t('Nouveau modèle')}
                    </Button>
                )}
            </Panel>
            <Panel
                title={form.id ? t('Modifier le modèle') : t('Nouveau modèle')}
            >
                <div className="grid gap-3">
                    <div className="grid gap-3 sm:grid-cols-4">
                        <Field label={t('Nom')} error={errors.name} required>
                            <Input
                                disabled={!canWrite}
                                value={form.name}
                                onChange={(e) =>
                                    setForm({ ...form, name: e.target.value })
                                }
                            />
                        </Field>
                        <Field label={t('Code')} error={errors.code} required>
                            <Input
                                disabled={!canWrite}
                                value={form.code}
                                onChange={(e) =>
                                    setForm({ ...form, code: e.target.value })
                                }
                            />
                        </Field>
                        <Field label={t('Type')}>
                            <NativeSelect
                                disabled={!canWrite}
                                value={form.type}
                                onChange={(e) =>
                                    setForm({ ...form, type: e.target.value })
                                }
                            >
                                {(types as string[]).map((ty) => (
                                    <option key={ty} value={ty}>
                                        {t(TYPE_LABELS[ty] ?? ty)}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        <Field label={t('Langue')}>
                            <NativeSelect
                                disabled={!canWrite}
                                value={form.language}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        language: e.target.value,
                                    })
                                }
                            >
                                <option value="fr">Français</option>
                                <option value="ar">العربية</option>
                            </NativeSelect>
                        </Field>
                    </div>
                    <Field
                        label={t('Texte')}
                        error={errors.body}
                        required
                        hint={`${t('Variables')} : ${(variables as string[]).map((v) => `{{${v}}}`).join(' ')}`}
                    >
                        <Textarea
                            disabled={!canWrite}
                            rows={12}
                            dir={form.language === 'ar' ? 'rtl' : 'ltr'}
                            value={form.body}
                            onChange={(e) =>
                                setForm({ ...form, body: e.target.value })
                            }
                        />
                    </Field>
                    <div className="flex flex-wrap gap-4 text-sm">
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                disabled={!canWrite}
                                checked={form.requires_rest_days}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        requires_rest_days: e.target.checked,
                                    })
                                }
                            />{' '}
                            {t('Demande une durée de repos')}
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                disabled={!canWrite}
                                checked={form.active}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        active: e.target.checked,
                                    })
                                }
                            />{' '}
                            {t('Actif')}
                        </label>
                    </div>
                    {canWrite && (
                        <Button
                            className="justify-self-start"
                            onClick={() =>
                                router.post(
                                    '/parametres/modeles',
                                    form as never,
                                    {
                                        preserveScroll: true,
                                        onSuccess: () => setErrors({}),
                                        onError: (e) =>
                                            setErrors(
                                                e as Record<string, string>,
                                            ),
                                    },
                                )
                            }
                        >
                            {t('Enregistrer')}
                        </Button>
                    )}
                </div>
            </Panel>
        </div>
    );
}

function AuditTab({ logs, chainValid }: Props) {
    const t = useT();
    const tz = useTimezone();
    const page = logs as Paginated<{
        id: number;
        action: string;
        user: string | null;
        subject_type: string;
        subject_id: number | null;
        meta: Record<string, unknown> | null;
        ip: string | null;
        created_at: string;
    }> | null;
    if (!page) {
        return null;
    }

    return (
        <Panel
            title={t("Journal d'audit")}
            actions={
                chainValid ? (
                    <span className="flex items-center gap-1 text-sm text-emerald-700">
                        <CheckCircle2 className="size-4" />{' '}
                        {t('Chaîne intègre')}
                    </span>
                ) : (
                    <span className="flex items-center gap-1 text-sm text-red-700">
                        <ShieldAlert className="size-4" />{' '}
                        {t('Chaîne altérée : contactez le support')}
                    </span>
                )
            }
        >
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="text-xs text-muted-foreground">
                        <tr className="border-b">
                            <th className="py-2 text-start font-medium">
                                {t('Date')}
                            </th>
                            <th className="py-2 text-start font-medium">
                                {t('Utilisateur')}
                            </th>
                            <th className="py-2 text-start font-medium">
                                {t('Action')}
                            </th>
                            <th className="py-2 text-start font-medium">
                                {t('Objet')}
                            </th>
                            <th className="py-2 text-start font-medium">
                                {t('Détails')}
                            </th>
                            <th className="py-2 text-start font-medium">IP</th>
                        </tr>
                    </thead>
                    <tbody>
                        {page.data.map((l) => (
                            <tr
                                key={l.id}
                                className="border-b align-top last:border-0"
                            >
                                <td className="py-1.5 whitespace-nowrap tabular-nums">
                                    {formatDateTime(l.created_at, tz)}
                                </td>
                                <td className="py-1.5">{l.user ?? '—'}</td>
                                <td className="py-1.5 font-mono text-xs">
                                    {l.action}
                                </td>
                                <td className="py-1.5">
                                    {l.subject_type
                                        ? `${l.subject_type} #${l.subject_id}`
                                        : '—'}
                                </td>
                                <td className="py-1.5 font-mono text-xs text-muted-foreground">
                                    {l.meta ? JSON.stringify(l.meta) : ''}
                                </td>
                                <td className="py-1.5 text-xs">{l.ip}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {page.last_page > 1 && (
                <nav className="mt-3 flex flex-wrap gap-1">
                    {page.links.map((l, i) =>
                        l.url ? (
                            <Link
                                key={i}
                                href={l.url}
                                className={`rounded px-2 py-1 text-sm ${l.active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                            >
                                <span
                                    dangerouslySetInnerHTML={{
                                        __html: l.label,
                                    }}
                                />
                            </Link>
                        ) : null,
                    )}
                </nav>
            )}
        </Panel>
    );
}

function ExportTab() {
    const t = useT();

    return (
        <Panel title={t('Export des données')}>
            <p className="mb-3 text-sm text-muted-foreground">
                {t(
                    "Téléchargez à tout moment les données administratives du cabinet (patients, rendez-vous, notes d'honoraires, paiements) au format CSV, lisible dans Excel. L'export est tracé dans le journal.",
                )}
            </p>
            <Button asChild>
                <a href="/parametres/export/telecharger">
                    <Download className="size-4" />{' '}
                    {t("Télécharger l'export (ZIP)")}
                </a>
            </Button>
        </Panel>
    );
}

CabinetSettings.layout = {
    breadcrumbs: [{ title: 'Paramètres', href: '/parametres' }],
};
