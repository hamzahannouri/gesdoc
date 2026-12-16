import { Head, Link, useForm } from '@inertiajs/react';
import {
    Field,
    NativeSelect,
    PageHeader,
    Panel,
} from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { money } from '@/lib/format';
import { useT } from '@/lib/i18n';

export type PlanOption = {
    id: number;
    name: string;
    max_users: number | null;
    price_monthly_cents: number;
    price_yearly_cents: number;
    modules?: string[];
};
export type MetierOption = { value: string; label: string; modules: string[] };
export type ModuleOption = { value: string; label: string; available: boolean };

type Props = {
    plans: PlanOption[];
    metiers: MetierOption[];
    modules: ModuleOption[];
    trialDays: number;
};

/** Modules checkboxes: those given by the plan or the métier are ticked and locked. */
export function ModulePicker({
    modules,
    included,
    value,
    onChange,
}: {
    modules: ModuleOption[];
    included: string[];
    value: string[];
    onChange: (v: string[]) => void;
}) {
    const t = useT();

    return (
        <div className="grid gap-2 sm:grid-cols-2">
            {modules.map((m) => {
                const fromPlan = included.includes(m.value);
                const checked = fromPlan || value.includes(m.value);

                return (
                    <label
                        key={m.value}
                        className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${fromPlan ? 'bg-muted/50' : ''}`}
                    >
                        <input
                            type="checkbox"
                            checked={checked}
                            disabled={fromPlan}
                            onChange={(e) =>
                                onChange(
                                    e.target.checked
                                        ? [...value, m.value]
                                        : value.filter((x) => x !== m.value),
                                )
                            }
                        />
                        <span className="flex-1">{t(m.label)}</span>
                        {fromPlan && (
                            <span className="text-xs text-muted-foreground">
                                {t('inclus')}
                            </span>
                        )}
                        {!m.available && (
                            <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-900">
                                {t('bientôt')}
                            </span>
                        )}
                    </label>
                );
            })}
        </div>
    );
}

export default function PlatformCabinetCreate({
    plans,
    metiers,
    modules,
    trialDays,
}: Props) {
    const t = useT();
    const form = useForm({
        name: '',
        city: '',
        phone: '',
        email: '',
        metier: metiers[0]?.value ?? 'generaliste',
        extra_modules: [] as string[],
        plan_id: plans[0]?.id ?? 0,
        billing_cycle: 'monthly',
        trial_days: trialDays,
        owner_title: 'Dr',
        owner_name: '',
        owner_email: '',
        owner_phone: '',
    });
    const plan = plans.find((p) => p.id === Number(form.data.plan_id));
    const metier = metiers.find((m) => m.value === form.data.metier);
    const included = [...(plan?.modules ?? []), ...(metier?.modules ?? [])];

    return (
        <>
            <Head title={t('Nouveau cabinet')} />
            <form
                className="flex flex-col gap-4 p-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.transform((d) => ({
                        ...d,
                        extra_modules: d.extra_modules.filter(
                            (m) => !included.includes(m),
                        ),
                    }));
                    form.post('/plateforme/cabinets');
                }}
            >
                <PageHeader
                    title={t('Nouveau cabinet')}
                    subtitle={t(
                        'Le médecin titulaire reçoit un e-mail pour choisir son mot de passe.',
                    )}
                />

                <div className="grid gap-4 lg:grid-cols-2">
                    <Panel title={t('Cabinet')}>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field
                                label={t('Nom du cabinet')}
                                error={form.errors.name}
                                required
                            >
                                <Input
                                    value={form.data.name}
                                    onChange={(e) =>
                                        form.setData('name', e.target.value)
                                    }
                                    placeholder={t('Ex. Cabinet Dr Alami')}
                                />
                            </Field>
                            <Field
                                label={t('Métier')}
                                error={form.errors.metier}
                                required
                            >
                                <NativeSelect
                                    value={form.data.metier}
                                    onChange={(e) =>
                                        form.setData('metier', e.target.value)
                                    }
                                >
                                    {metiers.map((m) => (
                                        <option key={m.value} value={m.value}>
                                            {t(m.label)}
                                        </option>
                                    ))}
                                </NativeSelect>
                            </Field>
                            <Field label={t('Ville')} error={form.errors.city}>
                                <Input
                                    value={form.data.city}
                                    onChange={(e) =>
                                        form.setData('city', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                label={t('Téléphone')}
                                error={form.errors.phone}
                            >
                                <Input
                                    dir="ltr"
                                    value={form.data.phone}
                                    onChange={(e) =>
                                        form.setData('phone', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                label={t('E-mail du cabinet')}
                                error={form.errors.email}
                            >
                                <Input
                                    type="email"
                                    dir="ltr"
                                    value={form.data.email}
                                    onChange={(e) =>
                                        form.setData('email', e.target.value)
                                    }
                                />
                            </Field>
                        </div>
                    </Panel>

                    <Panel title={t('Médecin titulaire (premier compte)')}>
                        <div className="grid gap-3 sm:grid-cols-[5rem_1fr]">
                            <Field label={t('Titre')}>
                                <Input
                                    value={form.data.owner_title}
                                    onChange={(e) =>
                                        form.setData(
                                            'owner_title',
                                            e.target.value,
                                        )
                                    }
                                />
                            </Field>
                            <Field
                                label={t('Nom complet')}
                                error={form.errors.owner_name}
                                required
                            >
                                <Input
                                    value={form.data.owner_name}
                                    onChange={(e) =>
                                        form.setData(
                                            'owner_name',
                                            e.target.value,
                                        )
                                    }
                                />
                            </Field>
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <Field
                                label={t('E-mail')}
                                error={form.errors.owner_email}
                                required
                            >
                                <Input
                                    type="email"
                                    dir="ltr"
                                    value={form.data.owner_email}
                                    onChange={(e) =>
                                        form.setData(
                                            'owner_email',
                                            e.target.value,
                                        )
                                    }
                                />
                            </Field>
                            <Field
                                label={t('Téléphone')}
                                error={form.errors.owner_phone}
                            >
                                <Input
                                    dir="ltr"
                                    value={form.data.owner_phone}
                                    onChange={(e) =>
                                        form.setData(
                                            'owner_phone',
                                            e.target.value,
                                        )
                                    }
                                />
                            </Field>
                        </div>
                    </Panel>
                </div>

                <Panel title={t('Abonnement')}>
                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field
                            label={t('Plan')}
                            error={form.errors.plan_id}
                            required
                        >
                            <NativeSelect
                                value={form.data.plan_id}
                                onChange={(e) =>
                                    form.setData(
                                        'plan_id',
                                        Number(e.target.value),
                                    )
                                }
                            >
                                {plans.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name} ·{' '}
                                        {p.max_users
                                            ? t(':n comptes', {
                                                  n: p.max_users,
                                              })
                                            : t('comptes illimités')}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        <Field
                            label={t('Facturation')}
                            error={form.errors.billing_cycle}
                            required
                        >
                            <NativeSelect
                                value={form.data.billing_cycle}
                                onChange={(e) =>
                                    form.setData(
                                        'billing_cycle',
                                        e.target.value,
                                    )
                                }
                            >
                                <option value="monthly">
                                    {t('Mensuelle')}{' '}
                                    {plan
                                        ? `· ${money(plan.price_monthly_cents)}`
                                        : ''}
                                </option>
                                <option value="yearly">
                                    {t('Annuelle')}{' '}
                                    {plan
                                        ? `· ${money(plan.price_yearly_cents)}`
                                        : ''}
                                </option>
                            </NativeSelect>
                        </Field>
                        <Field
                            label={t("Jours d'essai (0 = pas d'essai)")}
                            error={form.errors.trial_days}
                        >
                            <Input
                                type="number"
                                min={0}
                                max={90}
                                value={form.data.trial_days}
                                onChange={(e) =>
                                    form.setData(
                                        'trial_days',
                                        Number(e.target.value),
                                    )
                                }
                            />
                        </Field>
                    </div>
                </Panel>

                <Panel title={t('Modules')}>
                    <p className="mb-3 text-sm text-muted-foreground">
                        {t(
                            "Agenda, patients, consultations, ordonnances et facturation sont toujours inclus. Les modules du plan et du métier sont cochés d'office ; cochez les autres pour les ajouter à ce cabinet.",
                        )}
                    </p>
                    <ModulePicker
                        modules={modules}
                        included={included}
                        value={form.data.extra_modules}
                        onChange={(v) => form.setData('extra_modules', v)}
                    />
                </Panel>

                <div className="flex justify-end gap-2">
                    <Button variant="outline" asChild>
                        <Link href="/plateforme/cabinets">{t('Annuler')}</Link>
                    </Button>
                    <Button type="submit" disabled={form.processing}>
                        {t('Créer le cabinet')}
                    </Button>
                </div>
            </form>
        </>
    );
}
