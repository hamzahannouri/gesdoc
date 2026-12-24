import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    CheckCircle2,
    Download,
    Plus,
    ShieldAlert,
    Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
    | 'conventions'
    | 'rappels'
    | 'portail'
    | 'analyses'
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
    ['conventions', 'Tiers payant', () => true],
    ['rappels', 'Rappels', () => true],
    ['portail', 'Portail patient', () => true],
    ['analyses', 'Analyses biologiques', () => true],
    ['modeles', 'Modèles de documents', () => true],
    ['journal', "Journal d'audit", (p) => p.canAudit],
    ['export', 'Export des données', (p) => p.canExport],
];

export default function CabinetSettings(props: Props) {
    const t = useT();
    // On a phone the tabs scroll sideways: bring the open one into view.
    const current = useRef<HTMLAnchorElement>(null);
    useEffect(() => {
        current.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }, [props.tab]);

    return (
        <>
            <Head title={t('Paramètres')} />
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-4 md:p-5">
                <PageHeader title={t('Paramètres du cabinet')} />
                <nav
                    aria-label={t('Sections des paramètres')}
                    className="flex overflow-x-auto border-b md:flex-wrap"
                >
                    {TABS.filter(([, , show]) => show(props)).map(
                        ([key, label]) => (
                            <Link
                                key={key}
                                ref={props.tab === key ? current : undefined}
                                href={`/parametres/${key}`}
                                aria-current={
                                    props.tab === key ? 'page' : undefined
                                }
                                className={`shrink-0 border-b-[3px] px-3 py-2 text-sm whitespace-nowrap focus-visible:-outline-offset-2 ${props.tab === key ? 'border-primary font-semibold' : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'}`}
                            >
                                {t(label)}
                            </Link>
                        ),
                    )}
                </nav>
                {props.tab === 'cabinet' && <CabinetTab {...props} />}
                {props.tab === 'equipe' && <TeamTab {...props} />}
                {props.tab === 'horaires' && <ScheduleTab {...props} />}
                {props.tab === 'actes' && <ActsTab {...props} />}
                {props.tab === 'conventions' && <ConventionsTab {...props} />}
                {props.tab === 'rappels' && <RemindersTab {...props} />}
                {props.tab === 'portail' && <PortalTab {...props} />}
                {props.tab === 'analyses' && <LabTestsTab {...props} />}
                {props.tab === 'modeles' && <TemplatesTab {...props} />}
                {props.tab === 'journal' && <AuditTab {...props} />}
                {props.tab === 'export' && <ExportTab />}
            </div>
        </>
    );
}

function CabinetTab(props: Props) {
    return (
        <div className="flex flex-col gap-3">
            <CabinetForm {...props} />
            <BrandingForm branding={props.branding} canWrite={props.canWrite} />
        </div>
    );
}

function CabinetForm({ cabinet, settings, canWrite, dictationDriver }: Props) {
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
            dictation_enabled: Boolean(settings.dictation_enabled),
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
            className="grid items-start gap-3 lg:grid-cols-2"
        >
            <Panel title={t('Identité du cabinet (en-tête des documents)')}>
                <div className="grid items-end gap-3 sm:grid-cols-2">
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
                <div className="grid items-end gap-3 sm:grid-cols-2">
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
                    {(dictationDriver === 'browser' ||
                        dictationDriver === 'server') && (
                        <div className="grid gap-1 sm:col-span-2">
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    disabled={!canWrite}
                                    checked={data.settings.dictation_enabled}
                                    onChange={(e) =>
                                        s('dictation_enabled', e.target.checked)
                                    }
                                />
                                {t(
                                    'Permettre la dictée vocale des notes de consultation',
                                )}
                            </label>
                            <p className="text-xs text-muted-foreground">
                                {dictationDriver === 'browser'
                                    ? t(
                                          "La dictée utilise la reconnaissance vocale du navigateur : la voix est traitée par l'éditeur du navigateur (Google, Apple ou Microsoft), hors de l'hébergement GesDoc. À valider au regard de la loi 09-08 avant de l'activer.",
                                      )
                                    : t(
                                          "La voix est envoyée au serveur de transcription de la plateforme, puis effacée. Ni l'enregistrement ni le texte ne sont gardés en dehors du dossier.",
                                      )}
                            </p>
                        </div>
                    )}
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
        <div className="grid gap-3">
            <Panel
                flush
                title={t('Membres du cabinet')}
                actions={
                    seats && (
                        <span
                            data-tone="waiting"
                            className={`text-sm ${seats.max !== null && seats.used >= seats.max ? 'font-semibold text-(--tone)' : 'text-muted-foreground'}`}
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
                    <table className="gd-table gd-table-stack">
                        <thead>
                            <tr>
                                <th>{t('Nom')}</th>
                                <th>{t('Rôle')}</th>
                                <th>{t('Actif')}</th>
                                <th>{t('Hors ligne')}</th>
                                <th>{t('Double authentification')}</th>
                                <th>{t('Accès médical temporaire')}</th>
                                <th>{t('Couleur agenda')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(members as any[]).map((m) => (
                                <tr key={m.id}>
                                    <td className="gd-cell-main">
                                        <div className="font-semibold">
                                            {m.title ? `${m.title} ` : ''}
                                            {m.name}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {m.email}
                                        </div>
                                    </td>
                                    <td data-label={t('Rôle')}>
                                        {canManageUsers && !m.is_me ? (
                                            <NativeSelect
                                                className="w-52"
                                                aria-label={`${t('Rôle')} · ${m.name}`}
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
                                    <td data-label={t('Actif')}>
                                        <input
                                            type="checkbox"
                                            aria-label={`${t('Actif')} · ${m.name}`}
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
                                    <td data-label={t('Hors ligne')}>
                                        <input
                                            type="checkbox"
                                            aria-label={`${t('Hors ligne')} · ${m.name}`}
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
                                    <td
                                        data-label={t(
                                            'Double authentification',
                                        )}
                                    >
                                        {m.two_factor ? (
                                            <span data-tone="done">
                                                <CheckCircle2 className="inline size-4 text-(--tone)" />
                                            </span>
                                        ) : (
                                            <span
                                                className="gd-pill"
                                                data-tone="waiting"
                                            >
                                                {t('Non activée')}
                                            </span>
                                        )}
                                    </td>
                                    <td
                                        data-label={t(
                                            'Accès médical temporaire',
                                        )}
                                    >
                                        {m.role === 'assistante' &&
                                        canManageUsers ? (
                                            <div className="flex items-center gap-2">
                                                <NativeSelect
                                                    className="w-36"
                                                    aria-label={`${t('Accès médical temporaire')} · ${m.name}`}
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
                                    <td data-label={t('Couleur agenda')}>
                                        {(m.role === 'titulaire' ||
                                            m.role === 'collaborateur') && (
                                            <input
                                                type="color"
                                                aria-label={`${t('Couleur agenda')} · ${m.name}`}
                                                className="h-8 w-12 cursor-pointer rounded-md border bg-card disabled:cursor-default"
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
                <p className="border-t px-4 py-3 text-xs text-muted-foreground">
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
                        className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4"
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
                        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
                            <Button type="submit" disabled={invite.processing}>
                                <Plus className="size-4" />{' '}
                                {t("Envoyer l'invitation")}
                            </Button>
                            <span className="text-xs text-muted-foreground">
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
    const emptyType = {
        id: null as number | null,
        name: '',
        duration_minutes: 20,
        color: '#0f766e',
        active: true,
        online: false,
    };
    const [type, setType] = useState(emptyType);

    return (
        <div className="grid items-start gap-3 lg:grid-cols-2">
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
                            className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:grid-cols-[1fr_120px_120px_auto]"
                        >
                            <NativeSelect
                                className="col-span-3 sm:col-span-1"
                                aria-label={t('Jour')}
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
                                aria-label={t('Début')}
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
                                aria-label={t('Fin')}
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
                                    title={t('Supprimer')}
                                    aria-label={t('Supprimer')}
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
                        <div className="flex flex-wrap justify-between gap-2 border-t pt-3">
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
                <ul className="gd-rows -mx-4 -mt-4 mb-3 border-b text-sm">
                    {(types as any[]).map((ty) => (
                        <li
                            key={ty.id}
                            className={ty.active ? '' : 'opacity-50'}
                        >
                            <span
                                className="size-3 rounded-full"
                                style={{ background: ty.color }}
                            />
                            <span className="flex-1">{ty.name}</span>
                            {ty.online && (
                                <span className="gd-pill" data-tone="confirmed">
                                    {t('En ligne')}
                                </span>
                            )}
                            <span className="text-muted-foreground tabular-nums">
                                {ty.duration_minutes} min
                            </span>
                            {canWrite && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2 text-primary"
                                    onClick={() =>
                                        setType({
                                            id: ty.id,
                                            name: ty.name,
                                            duration_minutes:
                                                ty.duration_minutes,
                                            color: ty.color,
                                            active: ty.active,
                                            online: !!ty.online,
                                        })
                                    }
                                >
                                    {t('Modifier')}
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
                {canWrite && (
                    <div className="grid grid-cols-[1fr_90px_60px] gap-2">
                        <Input
                            placeholder={t('Nom du type')}
                            aria-label={t('Nom du type')}
                            value={type.name}
                            onChange={(e) =>
                                setType({ ...type, name: e.target.value })
                            }
                        />
                        <Input
                            type="number"
                            min={5}
                            aria-label={t('Durée (min)')}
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
                            className="p-1"
                            aria-label={t('Couleur agenda')}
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
                        <label className="col-span-3 flex items-center gap-2 text-sm">
                            <input
                                type="checkbox"
                                checked={type.online}
                                onChange={(e) =>
                                    setType({
                                        ...type,
                                        online: e.target.checked,
                                    })
                                }
                            />{' '}
                            {t('Réservable en ligne par les patients')}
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
                                        onSuccess: () => setType(emptyType),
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
        coefficient: '',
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
                coefficient: form.coefficient === '' ? null : form.coefficient,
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
        <div className="grid items-start gap-3 2xl:grid-cols-[minmax(0,1fr)_360px]">
            <Panel title={t('Catalogue des actes')} flush>
                <table className="gd-table gd-table-stack">
                    <thead>
                        <tr>
                            <th>{t('Code')}</th>
                            <th>{t('Libellé')}</th>
                            <th>{t('Type')}</th>
                            <th>{t('Cotation')}</th>
                            <th className="text-end!">{t('Tarif')}</th>
                            <th className="text-end!">{t('Fourchette')}</th>
                            <th />
                        </tr>
                    </thead>
                    <tbody>
                        {(acts as any[]).map((a) => (
                            <tr
                                key={a.id}
                                className={a.active ? '' : 'opacity-50'}
                            >
                                <td
                                    className="font-mono text-xs"
                                    data-label={t('Code')}
                                >
                                    {a.code}
                                </td>
                                <td className="gd-cell-main font-semibold">
                                    {a.label}
                                </td>
                                <td data-label={t('Type')}>
                                    {t(KIND_LABELS[a.kind] ?? a.kind)}
                                </td>
                                <td data-label={t('Cotation')}>
                                    {[
                                        a.key_letter,
                                        a.coefficient !== null
                                            ? Number(a.coefficient)
                                            : null,
                                    ]
                                        .filter((x) => x !== null && x !== '')
                                        .join(' ') || '—'}
                                </td>
                                <td
                                    className="text-end font-semibold whitespace-nowrap tabular-nums"
                                    data-label={t('Tarif')}
                                >
                                    {money(a.price_cents)}
                                </td>
                                <td
                                    className="text-end text-xs text-muted-foreground tabular-nums"
                                    data-label={t('Fourchette')}
                                >
                                    <bdi
                                        dir="ltr"
                                        className="whitespace-nowrap"
                                    >
                                        {a.min_price_cents !== null ||
                                        a.max_price_cents !== null
                                            ? `${money(a.min_price_cents ?? a.price_cents)} – ${money(a.max_price_cents ?? a.price_cents)}`
                                            : '—'}
                                    </bdi>
                                </td>
                                <td className="text-end">
                                    {canWrite && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 px-2 text-primary"
                                            onClick={() =>
                                                setForm({
                                                    id: a.id,
                                                    code: a.code,
                                                    label: a.label,
                                                    kind: a.kind,
                                                    key_letter:
                                                        a.key_letter ?? '',
                                                    coefficient:
                                                        a.coefficient !== null
                                                            ? String(
                                                                  Number(
                                                                      a.coefficient,
                                                                  ),
                                                              )
                                                            : '',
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
                                        </Button>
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
                            label={t('Coefficient (cotation)')}
                            error={errors.coefficient}
                            hint={t(
                                'Exemple : lettre clé K et coefficient 20 pour K 20.',
                            )}
                        >
                            <Input
                                type="number"
                                step="0.01"
                                min={0}
                                value={form.coefficient}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        coefficient: e.target.value,
                                    })
                                }
                            />
                        </Field>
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

function ConventionsTab({ organisms, conventions, canWrite }: Props) {
    const t = useT();
    const byOrganism = Object.fromEntries(
        (conventions as any[]).map((c) => [c.insurance_organism_id, c]),
    );
    const [edit, setEdit] = useState<{
        id: number;
        rate: string;
        active: boolean;
        notes: string;
    } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const KIND: Record<string, string> = {
        amo: 'AMO',
        mutuelle: 'Mutuelle',
        assurance: 'Assurance',
    };

    const save = () =>
        edit &&
        router.post(
            '/parametres/conventions',
            {
                insurance_organism_id: edit.id,
                rate: Number(edit.rate),
                active: edit.active,
                notes: edit.notes || null,
            } as never,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setEdit(null);
                    setError(null);
                },
                onError: (e) => setError(Object.values(e)[0] as string),
            },
        );

    return (
        <Panel title={t('Conventions de tiers payant')} flush>
            <p className="px-4 py-3 text-sm text-muted-foreground">
                {t(
                    'Le tiers payant est proposé à la caisse seulement pour les organismes avec une convention active. Le taux est la part payée par l’organisme.',
                )}
            </p>
            <table className="gd-table gd-table-stack">
                <thead>
                    <tr>
                        <th>{t('Organisme')}</th>
                        <th>{t('Type')}</th>
                        <th className="text-end!">{t('Part organisme')}</th>
                        <th>{t('Convention')}</th>
                        <th />
                    </tr>
                </thead>
                <tbody>
                    {(organisms as any[]).map((o) => {
                        const c = byOrganism[o.id];
                        const editing =
                            edit !== null && edit.id === o.id ? edit : null;

                        return (
                            <tr key={o.id}>
                                <td className="gd-cell-main font-semibold">
                                    {o.name}
                                </td>
                                <td data-label={t('Type')}>
                                    {t(KIND[o.kind] ?? o.kind)}
                                </td>
                                <td
                                    className="text-end tabular-nums"
                                    data-label={t('Part organisme')}
                                >
                                    {editing ? (
                                        <Input
                                            className="ms-auto inline-flex w-20"
                                            aria-label={t('Part organisme')}
                                            type="number"
                                            min={1}
                                            max={100}
                                            value={editing.rate}
                                            onChange={(e) =>
                                                setEdit({
                                                    ...editing,
                                                    rate: e.target.value,
                                                })
                                            }
                                        />
                                    ) : c ? (
                                        `${c.rate} %`
                                    ) : (
                                        '—'
                                    )}
                                </td>
                                <td data-label={t('Convention')}>
                                    {editing ? (
                                        <div className="flex flex-wrap items-center gap-2">
                                            <label className="flex items-center gap-1">
                                                <input
                                                    type="checkbox"
                                                    checked={editing.active}
                                                    onChange={(e) =>
                                                        setEdit({
                                                            ...editing,
                                                            active: e.target
                                                                .checked,
                                                        })
                                                    }
                                                />{' '}
                                                {t('Active')}
                                            </label>
                                            <Input
                                                value={editing.notes}
                                                placeholder={t(
                                                    'Note (n° de convention…)',
                                                )}
                                                aria-label={t(
                                                    'Note (n° de convention…)',
                                                )}
                                                className="w-52"
                                                onChange={(e) =>
                                                    setEdit({
                                                        ...editing,
                                                        notes: e.target.value,
                                                    })
                                                }
                                            />
                                        </div>
                                    ) : c ? (
                                        (c.active
                                            ? t('Active')
                                            : t('Suspendue')) +
                                        (c.notes ? ` · ${c.notes}` : '')
                                    ) : (
                                        t('Aucune')
                                    )}
                                </td>
                                <td className="text-end">
                                    {canWrite && !editing && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 px-2 text-primary"
                                            onClick={() =>
                                                setEdit({
                                                    id: o.id,
                                                    rate: String(
                                                        c?.rate ??
                                                            o.default_rate ??
                                                            70,
                                                    ),
                                                    active: c?.active ?? true,
                                                    notes: c?.notes ?? '',
                                                })
                                            }
                                        >
                                            {c ? t('Modifier') : t('Ajouter')}
                                        </Button>
                                    )}
                                    {editing && (
                                        <span className="flex justify-end gap-2">
                                            <Button size="sm" onClick={save}>
                                                {t('Enregistrer')}
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setEdit(null)}
                                            >
                                                {t('Annuler')}
                                            </Button>
                                        </span>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {error && (
                <p className="border-t px-4 py-2 text-sm text-destructive">
                    {error}
                </p>
            )}
        </Panel>
    );
}

function LabTestsTab({ labTests, canEditLab }: Props) {
    const t = useT();
    const empty = {
        id: null as number | null,
        code: '',
        name: '',
        name_ar: '',
        unit: '',
        decimals: '1',
        low: '',
        high: '',
        key: false,
        active: true,
    };
    const [form, setForm] = useState<typeof empty | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const save = () =>
        form &&
        router.post(
            '/parametres/analyses',
            {
                ...form,
                decimals: Number(form.decimals),
                low: form.low === '' ? null : Number(form.low),
                high: form.high === '' ? null : Number(form.high),
                name_ar: form.name_ar || null,
            } as never,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setForm(null);
                    setErrors({});
                },
                onError: (e) => setErrors(e as Record<string, string>),
            },
        );
    const range = (r: any[] | null) => {
        if (!r?.length) return '—';
        return r
            .map(
                (x) =>
                    `${x.sex ? x.sex + ' ' : ''}${x.min_age != null ? `≥${x.min_age} ${t('ans')} ` : ''}${x.low ?? '…'} – ${x.high ?? '…'}`,
            )
            .join(' · ');
    };

    return (
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
            <Panel title={t('Référentiel des analyses')} flush>
                <p className="px-4 py-3 text-sm text-muted-foreground">
                    {t(
                        'Les valeurs normales du référentiel commun sont indicatives (adulte) et doivent être vérifiées avec le laboratoire du patient. Les analyses marquées « clé » s’affichent dans la fiche patient et pendant la consultation.',
                    )}
                </p>
                <table className="gd-table gd-table-stack">
                    <thead>
                        <tr>
                            <th>{t('Code')}</th>
                            <th>{t('Analyse')}</th>
                            <th>{t('Unité')}</th>
                            <th>{t('Valeurs normales')}</th>
                            <th />
                        </tr>
                    </thead>
                    <tbody>
                        {(labTests as any[]).map((l) => (
                            <tr
                                key={l.id}
                                className={l.active ? '' : 'opacity-50'}
                            >
                                <td
                                    className="font-mono text-xs"
                                    data-label={t('Code')}
                                >
                                    {l.code}
                                </td>
                                <td className="gd-cell-main">
                                    {l.name}{' '}
                                    {l.key && (
                                        <span
                                            className="gd-pill ms-1"
                                            data-tone="confirmed"
                                        >
                                            {t('clé')}
                                        </span>
                                    )}
                                    {!l.own && (
                                        <span className="ms-1 text-xs text-muted-foreground">
                                            ({t('commun')})
                                        </span>
                                    )}
                                </td>
                                <td data-label={t('Unité')}>
                                    {[
                                        l.unit,
                                        ...((l.alt_units ?? []) as any[]).map(
                                            (a) => a.unit,
                                        ),
                                    ].join(', ')}
                                </td>
                                <td
                                    className="text-xs"
                                    data-label={t('Valeurs normales')}
                                >
                                    {range(l.ranges)}
                                </td>
                                <td className="text-end">
                                    {canEditLab && l.own && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 px-2 text-primary"
                                            onClick={() =>
                                                setForm({
                                                    id: l.id,
                                                    code: l.code,
                                                    name: l.name,
                                                    name_ar: l.name_ar ?? '',
                                                    unit: l.unit,
                                                    decimals: String(
                                                        l.decimals,
                                                    ),
                                                    low: String(
                                                        l.ranges?.[0]?.low ??
                                                            '',
                                                    ),
                                                    high: String(
                                                        l.ranges?.[0]?.high ??
                                                            '',
                                                    ),
                                                    key: l.key,
                                                    active: l.active,
                                                })
                                            }
                                        >
                                            {t('Modifier')}
                                        </Button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Panel>
            {canEditLab && (
                <Panel
                    title={
                        form?.id
                            ? t('Modifier une analyse')
                            : t('Ajouter une analyse')
                    }
                >
                    {!form ? (
                        <Button
                            variant="outline"
                            onClick={() => setForm(empty)}
                        >
                            <Plus className="size-4" />{' '}
                            {t('Nouvelle analyse du cabinet')}
                        </Button>
                    ) : (
                        <div className="flex flex-col gap-3">
                            <Field label={t('Code')} error={errors.code}>
                                <Input
                                    value={form.code}
                                    disabled={!!form.id}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            code: e.target.value.toUpperCase(),
                                        })
                                    }
                                    placeholder="VITD"
                                />
                            </Field>
                            <Field label={t('Nom')} error={errors.name}>
                                <Input
                                    value={form.name}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            name: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                            <Field
                                label={t('Nom en arabe')}
                                error={errors.name_ar}
                            >
                                <Input
                                    dir="rtl"
                                    value={form.name_ar}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            name_ar: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                            <div className="grid grid-cols-2 gap-2">
                                <Field label={t('Unité')} error={errors.unit}>
                                    <Input
                                        value={form.unit}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                unit: e.target.value,
                                            })
                                        }
                                    />
                                </Field>
                                <Field
                                    label={t('Décimales')}
                                    error={errors.decimals}
                                >
                                    <Input
                                        type="number"
                                        min={0}
                                        max={4}
                                        value={form.decimals}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                decimals: e.target.value,
                                            })
                                        }
                                    />
                                </Field>
                                <Field
                                    label={t('Valeur normale basse')}
                                    error={errors.low}
                                >
                                    <Input
                                        type="number"
                                        step="any"
                                        value={form.low}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                low: e.target.value,
                                            })
                                        }
                                    />
                                </Field>
                                <Field
                                    label={t('Valeur normale haute')}
                                    error={errors.high}
                                >
                                    <Input
                                        type="number"
                                        step="any"
                                        value={form.high}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                high: e.target.value,
                                            })
                                        }
                                    />
                                </Field>
                            </div>
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={form.key}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            key: e.target.checked,
                                        })
                                    }
                                />{' '}
                                {t('Résultat clé (affiché dans la fiche)')}
                            </label>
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
                                {t('Active')}
                            </label>
                            <div className="flex gap-2">
                                <Button onClick={save}>
                                    {t('Enregistrer')}
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setForm(null);
                                        setErrors({});
                                    }}
                                >
                                    {t('Annuler')}
                                </Button>
                            </div>
                        </div>
                    )}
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
        <div className="grid items-start gap-3 lg:grid-cols-[320px_minmax(0,1fr)]">
            <Panel title={t('Modèles')} flush>
                <ul className="divide-y text-sm">
                    {(templates as any[]).map((tpl) => (
                        <li
                            key={tpl.id}
                            className={tpl.active ? '' : 'opacity-50'}
                        >
                            <button
                                type="button"
                                aria-current={
                                    form.id === tpl.id ? 'true' : undefined
                                }
                                className="w-full border-s-[3px] border-transparent px-4 py-2 text-start hover:bg-muted focus-visible:-outline-offset-2 aria-current:border-primary aria-current:bg-accent aria-current:font-semibold"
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
                                <span className="block text-xs font-normal text-muted-foreground">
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
                        className="m-3"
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
            flush
            title={t("Journal d'audit")}
            actions={
                chainValid ? (
                    <span className="gd-pill" data-tone="done">
                        <CheckCircle2 className="size-4" />{' '}
                        {t('Chaîne intègre')}
                    </span>
                ) : (
                    <span className="gd-pill" data-tone="missed">
                        <ShieldAlert className="size-4" />{' '}
                        {t('Chaîne altérée : contactez le support')}
                    </span>
                )
            }
        >
            <div className="overflow-x-auto">
                <table className="gd-table gd-table-stack">
                    <thead>
                        <tr>
                            <th>{t('Date')}</th>
                            <th>{t('Utilisateur')}</th>
                            <th>{t('Action')}</th>
                            <th>{t('Objet')}</th>
                            <th>{t('Détails')}</th>
                            <th>IP</th>
                        </tr>
                    </thead>
                    <tbody>
                        {page.data.map((l) => (
                            <tr key={l.id} className="align-top">
                                <td
                                    className="whitespace-nowrap tabular-nums"
                                    data-label={t('Date')}
                                >
                                    {formatDateTime(l.created_at, tz)}
                                </td>
                                <td data-label={t('Utilisateur')}>
                                    {l.user ?? '—'}
                                </td>
                                <td
                                    className="font-mono text-xs"
                                    data-label={t('Action')}
                                >
                                    {l.action}
                                </td>
                                <td data-label={t('Objet')}>
                                    {l.subject_type
                                        ? `${l.subject_type} #${l.subject_id}`
                                        : '—'}
                                </td>
                                <td
                                    className="max-w-80 font-mono text-xs break-all text-muted-foreground"
                                    data-label={t('Détails')}
                                >
                                    {l.meta ? JSON.stringify(l.meta) : ''}
                                </td>
                                <td className="text-xs">{l.ip}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {page.last_page > 1 && (
                <nav className="flex flex-wrap gap-1 border-t p-3">
                    {page.links.map((l, i) =>
                        l.url ? (
                            <Link
                                key={i}
                                href={l.url}
                                aria-current={l.active ? 'page' : undefined}
                                className={`rounded-md px-2.5 py-1 text-sm ${l.active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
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

const GSM =
    /^[A-Za-z0-9 \r\n@£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\[~\]|€]*$/;

/** Same count as ReminderService::smsSegments. */
function smsSegments(text: string): number {
    const [single, multi] = GSM.test(text) ? [160, 153] : [70, 67];
    // SMS segments count UTF-16 units (an emoji takes two).
    const length = text.length;

    return length <= single ? 1 : Math.ceil(length / multi);
}

const REMINDER_KINDS: [string, string][] = [
    ['day_before', 'La veille'],
    ['two_hours', '2 heures avant'],
    ['follow_up', 'Rappel de suivi'],
];

function RemindersTab({
    reminderSettings,
    smsCredits,
    creditMovements,
    sendingWindow,
    sampleLink,
    canWrite,
    cabinetName,
}: Props) {
    const t = useT();
    const tz = useTimezone();
    const form = useForm(
        reminderSettings as {
            reminders_enabled: boolean;
            reminder_two_hours: boolean;
            reminder_templates: Record<string, Record<string, string>>;
        },
    );
    const { data, setData } = form;
    const errors = form.errors as Record<string, string | undefined>;
    const sample = (text: string, lang: string) =>
        text
            .replaceAll('{patient}', lang === 'ar' ? 'سارة' : 'Sara')
            .replaceAll('{date}', '16/12/2026')
            .replaceAll('{heure}', '10:30')
            .replaceAll('{cabinet}', cabinetName ?? 'Cabinet')
            .replaceAll('{telephone}', '05 22 00 00 00')
            .replaceAll('{lien}', sampleLink);
    const setTemplate = (kind: string, lang: string, value: string) =>
        setData('reminder_templates', {
            ...data.reminder_templates,
            [kind]: { ...data.reminder_templates[kind], [lang]: value },
        });

    return (
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Panel title={t('Rappels de rendez-vous')}>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post('/parametres/rappels', {
                            preserveScroll: true,
                        });
                    }}
                >
                    <p className="text-sm text-muted-foreground">
                        {t(
                            'Les rappels partent seulement aux patients qui ont donné leur accord, entre :from et :to. Ils ne disent jamais le motif du rendez-vous.',
                            { from: sendingWindow[0], to: sendingWindow[1] },
                        )}
                    </p>
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            disabled={!canWrite}
                            checked={data.reminders_enabled}
                            onChange={(e) =>
                                setData('reminders_enabled', e.target.checked)
                            }
                        />
                        {t('Envoyer les rappels automatiquement (la veille)')}
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            disabled={!canWrite}
                            checked={data.reminder_two_hours}
                            onChange={(e) =>
                                setData('reminder_two_hours', e.target.checked)
                            }
                        />
                        {t('Envoyer aussi un rappel 2 heures avant')}
                    </label>
                    <p className="text-xs text-muted-foreground">
                        {t(
                            'Variables : {patient}, {date}, {heure}, {cabinet}, {telephone}, {lien}',
                        )}
                    </p>
                    {REMINDER_KINDS.map(([kind, label]) => (
                        <div
                            key={kind}
                            className="grid gap-2 rounded-md border p-3"
                        >
                            <div className="text-sm font-bold">{t(label)}</div>
                            {['fr', 'ar'].map((lang) => {
                                const value =
                                    data.reminder_templates?.[kind]?.[lang] ??
                                    '';
                                const preview = sample(value, lang);

                                return (
                                    <Field
                                        key={lang}
                                        label={
                                            lang === 'fr'
                                                ? t('Français')
                                                : t('Arabe')
                                        }
                                        error={
                                            errors[
                                                `reminder_templates.${kind}.${lang}`
                                            ]
                                        }
                                    >
                                        <Textarea
                                            rows={2}
                                            dir={lang === 'ar' ? 'rtl' : 'ltr'}
                                            disabled={!canWrite}
                                            value={value}
                                            onChange={(e) =>
                                                setTemplate(
                                                    kind,
                                                    lang,
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        <div
                                            className="text-xs text-muted-foreground"
                                            dir={lang === 'ar' ? 'rtl' : 'ltr'}
                                        >
                                            {preview}
                                            <span className="ms-2 whitespace-nowrap">
                                                (
                                                {t(':n SMS', {
                                                    n: smsSegments(preview),
                                                })}
                                                )
                                            </span>
                                        </div>
                                    </Field>
                                );
                            })}
                        </div>
                    ))}
                    {canWrite && (
                        <div>
                            <Button type="submit" disabled={form.processing}>
                                {t('Enregistrer')}
                            </Button>
                        </div>
                    )}
                </form>
            </Panel>
            <Panel title={t('Crédits SMS')}>
                <div className="font-display text-4xl font-bold tabular-nums">
                    {smsCredits}
                </div>
                <p className="mb-3 text-xs text-muted-foreground">
                    {t(
                        'Un SMS en arabe compte double au-delà de 70 caractères. WhatsApp et e-mail ne consomment pas de crédits.',
                    )}
                </p>
                {(creditMovements as any[]).length === 0 ? (
                    <Empty>{t('Aucun mouvement.')}</Empty>
                ) : (
                    <ul className="divide-y text-sm">
                        {(creditMovements as any[]).map((m) => (
                            <li
                                key={m.id}
                                className="flex justify-between gap-2 py-1"
                            >
                                <span className="truncate">
                                    {m.reason}{' '}
                                    <span className="text-xs text-muted-foreground">
                                        {formatDateTime(m.created_at, tz)}
                                    </span>
                                </span>
                                <span
                                    className={`tabular-nums ${m.amount < 0 ? 'text-muted-foreground' : 'text-(--st-done)'}`}
                                >
                                    {m.amount > 0 ? `+${m.amount}` : m.amount}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
        </div>
    );
}

type PortalSettings = {
    slug: string | null;
    url: string | null;
    portal_enabled: boolean;
    portal_booking: boolean;
    portal_days_ahead: number;
    portal_min_notice_hours: number;
    portal_change_hours: number;
    portal_message: string | null;
    portal_map_url: string | null;
    portal_code_template: Record<string, string>;
};

function PortalTab({ portal, types, hasSchedules, canWrite }: Props) {
    const t = useT();
    const settings = portal as PortalSettings;
    const form = useForm({
        ...settings,
        slug: settings.slug ?? '',
        portal_message: settings.portal_message ?? '',
        portal_map_url: settings.portal_map_url ?? '',
    });
    const { data, setData } = form;
    const errors = form.errors as Record<string, string | undefined>;
    const onlineTypes = (types as any[]).filter((ty) => ty.active && ty.online);

    return (
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Panel title={t('Portail patient')}>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post('/parametres/portail', {
                            preserveScroll: true,
                        });
                    }}
                >
                    <p className="text-sm text-muted-foreground">
                        {t(
                            "Une page publique du cabinet : adresse, horaires et, si vous le voulez, prise de rendez-vous en ligne. Le patient confirme son numéro par un code SMS. Aucune donnée médicale n'y est visible.",
                        )}
                    </p>
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            disabled={!canWrite}
                            checked={data.portal_enabled}
                            onChange={(e) =>
                                setData('portal_enabled', e.target.checked)
                            }
                        />
                        {t('Publier la page du cabinet')}
                    </label>
                    <Field
                        label={t('Adresse de la page')}
                        error={errors.slug}
                        hint={t(
                            'Lettres minuscules sans accents, chiffres et tirets. Exemple : dr-alami-casablanca',
                        )}
                    >
                        <div
                            className="flex flex-wrap items-center gap-1 text-sm"
                            dir="ltr"
                        >
                            <span className="break-all text-muted-foreground">
                                {window.location.origin}/c/
                            </span>
                            <Input
                                className="min-w-40 flex-1"
                                disabled={!canWrite}
                                value={data.slug}
                                onChange={(e) =>
                                    setData(
                                        'slug',
                                        e.target.value.toLowerCase(),
                                    )
                                }
                            />
                        </div>
                    </Field>
                    <Field
                        label={t('Message affiché sur la page')}
                        error={errors.portal_message}
                    >
                        <Textarea
                            rows={2}
                            disabled={!canWrite}
                            value={data.portal_message}
                            onChange={(e) =>
                                setData('portal_message', e.target.value)
                            }
                        />
                    </Field>
                    <Field
                        label={t("Lien du plan d'accès")}
                        error={errors.portal_map_url}
                        hint={t(
                            'Lien Google Maps ou autre, commençant par https://',
                        )}
                    >
                        <Input
                            disabled={!canWrite}
                            dir="ltr"
                            value={data.portal_map_url}
                            onChange={(e) =>
                                setData('portal_map_url', e.target.value)
                            }
                        />
                    </Field>
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            disabled={!canWrite}
                            checked={data.portal_booking}
                            onChange={(e) =>
                                setData('portal_booking', e.target.checked)
                            }
                        />
                        {t('Permettre la prise de rendez-vous en ligne')}
                    </label>
                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field
                            label={t("Jours ouverts à l'avance")}
                            error={errors.portal_days_ahead}
                        >
                            <Input
                                type="number"
                                min={1}
                                max={90}
                                disabled={!canWrite}
                                value={data.portal_days_ahead}
                                onChange={(e) =>
                                    setData(
                                        'portal_days_ahead',
                                        Number(e.target.value),
                                    )
                                }
                            />
                        </Field>
                        <Field
                            label={t('Délai minimum (heures)')}
                            error={errors.portal_min_notice_hours}
                        >
                            <Input
                                type="number"
                                min={0}
                                max={72}
                                disabled={!canWrite}
                                value={data.portal_min_notice_hours}
                                onChange={(e) =>
                                    setData(
                                        'portal_min_notice_hours',
                                        Number(e.target.value),
                                    )
                                }
                            />
                        </Field>
                        <Field
                            label={t(
                                "Déplacement possible jusqu'à (heures avant)",
                            )}
                            error={errors.portal_change_hours}
                        >
                            <Input
                                type="number"
                                min={0}
                                max={168}
                                disabled={!canWrite}
                                value={data.portal_change_hours}
                                onChange={(e) =>
                                    setData(
                                        'portal_change_hours',
                                        Number(e.target.value),
                                    )
                                }
                            />
                        </Field>
                    </div>
                    <div className="grid gap-2 rounded-md border p-3">
                        <div className="text-sm font-medium">
                            {t('SMS du code de confirmation')}
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {t(
                                'Variables : {code}, {cabinet}. Chaque code consomme un crédit SMS.',
                            )}
                        </p>
                        {['fr', 'ar'].map((lang) => (
                            <Field
                                key={lang}
                                label={
                                    lang === 'fr' ? t('Français') : t('Arabe')
                                }
                                error={errors[`portal_code_template.${lang}`]}
                            >
                                <Input
                                    disabled={!canWrite}
                                    dir={lang === 'ar' ? 'rtl' : 'ltr'}
                                    value={
                                        data.portal_code_template?.[lang] ?? ''
                                    }
                                    onChange={(e) =>
                                        setData('portal_code_template', {
                                            ...data.portal_code_template,
                                            [lang]: e.target.value,
                                        })
                                    }
                                />
                            </Field>
                        ))}
                    </div>
                    {canWrite && (
                        <div>
                            <Button type="submit" disabled={form.processing}>
                                {t('Enregistrer')}
                            </Button>
                        </div>
                    )}
                </form>
            </Panel>
            <Panel title={t('État')}>
                <ul className="grid gap-2 text-sm">
                    <li className="flex items-start gap-2">
                        {settings.portal_enabled && settings.url ? (
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-(--st-done)" />
                        ) : (
                            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-(--st-waiting)" />
                        )}
                        <span>
                            {settings.portal_enabled && settings.url ? (
                                <>
                                    {t('Page publiée :')}{' '}
                                    <a
                                        className="break-all text-primary underline"
                                        href={settings.url}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        {settings.url}
                                    </a>
                                </>
                            ) : (
                                t('Page non publiée.')
                            )}
                        </span>
                    </li>
                    <li className="flex items-start gap-2">
                        {hasSchedules ? (
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-(--st-done)" />
                        ) : (
                            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-(--st-waiting)" />
                        )}
                        <span>
                            {hasSchedules
                                ? t('Horaires renseignés.')
                                : t(
                                      'Renseignez les horaires des médecins pour proposer des créneaux.',
                                  )}
                        </span>
                    </li>
                    <li className="flex items-start gap-2">
                        {onlineTypes.length > 0 ? (
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-(--st-done)" />
                        ) : (
                            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-(--st-waiting)" />
                        )}
                        <span>
                            {onlineTypes.length > 0
                                ? t('Types réservables en ligne : :list', {
                                      list: onlineTypes
                                          .map((ty) => ty.name)
                                          .join(', '),
                                  })
                                : t(
                                      "Aucun type de rendez-vous n'est réservable en ligne. Cochez-le dans Horaires et types de RDV.",
                                  )}
                        </span>
                    </li>
                </ul>
                <Link
                    href="/parametres/horaires"
                    className="mt-3 inline-block text-sm text-primary underline"
                >
                    {t('Horaires et types de RDV')}
                </Link>
            </Panel>
        </div>
    );
}
