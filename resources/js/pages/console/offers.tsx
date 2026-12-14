import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import { Field, PageHeader, Panel } from '@/components/gesdoc/fields';
import { Pill } from '@/components/gesdoc/pill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { money, toCents } from '@/lib/format';
import { useT } from '@/lib/i18n';

type Plan = {
    id: number | null;
    code: string;
    name: string;
    monthly_price_cents: number | null;
    yearly_price_cents?: number | null;
    max_doctors: number | null;
    max_users: number | null;
    sms_per_month: number;
    storage_mb: number | null;
    features: string[];
    public: boolean;
    active: boolean;
    position: number;
};
type Promo = {
    id: number | null;
    code: string;
    percent_off: number;
    months: number;
    max_uses: number | null;
    uses?: number;
    expires_on: string | null;
    active: boolean;
};
type Props = { plans: Plan[]; promos: Promo[]; features: string[] };

const FEATURE_LABELS: Record<string, string> = {
    sms_reminders: 'Rappels SMS et WhatsApp',
    amo: 'Feuilles de soins et tiers payant',
    advanced_stats: 'Statistiques et exports comptables',
};

const num = (v: string): number | null => (v.trim() === '' ? null : Number(v));

/** SP-06: plans, prices, quotas and promo codes. */
export default function Offers({ plans, promos, features }: Props) {
    const t = useT();
    const blankPlan: Plan = {
        id: null,
        code: '',
        name: '',
        monthly_price_cents: 0,
        max_doctors: 1,
        max_users: 2,
        sms_per_month: 0,
        storage_mb: 5120,
        features: [],
        public: true,
        active: true,
        position: plans.length,
    };
    const blankPromo: Promo = {
        id: null,
        code: '',
        percent_off: 20,
        months: 3,
        max_uses: null,
        expires_on: null,
        active: true,
    };

    return (
        <>
            <Head title={t('Offre et codes promo')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t('Offre et codes promo')}
                    subtitle={t(
                        'Les prix sont hors taxes. Un changement de prix vaut pour les prochaines factures, pas pour celles déjà émises.',
                    )}
                />
                <div className="grid gap-4 xl:grid-cols-2">
                    {plans.map((p) => (
                        <PlanForm key={p.id} plan={p} features={features} />
                    ))}
                    <PlanForm plan={blankPlan} features={features} />
                </div>
                <Panel title={t('Codes promotionnels')}>
                    <div className="grid gap-2">
                        {promos.map((p) => (
                            <PromoForm key={p.id} promo={p} />
                        ))}
                        <PromoForm promo={blankPromo} />
                    </div>
                </Panel>
            </div>
        </>
    );
}

function PlanForm({ plan, features }: { plan: Plan; features: string[] }) {
    const t = useT();
    const [form, setForm] = useState({
        code: plan.code,
        name: plan.name,
        price:
            plan.monthly_price_cents === null
                ? ''
                : String(plan.monthly_price_cents / 100),
        max_doctors: plan.max_doctors === null ? '' : String(plan.max_doctors),
        max_users: plan.max_users === null ? '' : String(plan.max_users),
        sms_per_month: String(plan.sms_per_month),
        storage_mb: plan.storage_mb === null ? '' : String(plan.storage_mb),
        features: plan.features,
        public: plan.public,
        active: plan.active,
        position: plan.position,
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const save = () =>
        router.post(
            '/console/offre/formules',
            {
                id: plan.id,
                code: form.code,
                name: form.name,
                monthly_price_cents:
                    form.price.trim() === '' ? null : toCents(form.price),
                max_doctors: num(form.max_doctors),
                max_users: num(form.max_users),
                sms_per_month: Number(form.sms_per_month || 0),
                storage_mb: num(form.storage_mb),
                features: form.features,
                public: form.public,
                active: form.active,
                position: form.position,
            },
            {
                preserveScroll: true,
                onSuccess: () => setErrors({}),
                onError: setErrors,
            },
        );
    const toggle = (f: string) =>
        setForm({
            ...form,
            features: form.features.includes(f)
                ? form.features.filter((x) => x !== f)
                : [...form.features, f],
        });

    return (
        <Panel
            title={plan.id ? plan.name : t('Nouvelle formule')}
            actions={
                plan.id ? (
                    <div className="flex gap-1">
                        {!plan.active && <Pill>{t('Désactivée')}</Pill>}
                        {plan.active && !plan.public && (
                            <Pill tone="amber">{t('Sur devis')}</Pill>
                        )}
                        {plan.yearly_price_cents ? (
                            <Pill tone="blue">
                                {t('Annuel : :p', {
                                    p: money(plan.yearly_price_cents),
                                })}
                            </Pill>
                        ) : null}
                    </div>
                ) : undefined
            }
        >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Field label={t('Code')} error={errors.code}>
                    <Input
                        value={form.code}
                        onChange={(e) =>
                            setForm({ ...form, code: e.target.value })
                        }
                    />
                </Field>
                <Field label={t('Nom')} error={errors.name}>
                    <Input
                        value={form.name}
                        onChange={(e) =>
                            setForm({ ...form, name: e.target.value })
                        }
                    />
                </Field>
                <Field
                    label={t('Prix mensuel HT (MAD)')}
                    hint={t('Vide : sur devis')}
                    error={errors.monthly_price_cents}
                >
                    <Input
                        inputMode="decimal"
                        value={form.price}
                        onChange={(e) =>
                            setForm({ ...form, price: e.target.value })
                        }
                    />
                </Field>
                <Field label={t('Ordre')}>
                    <Input
                        type="number"
                        value={form.position}
                        onChange={(e) =>
                            setForm({
                                ...form,
                                position: Number(e.target.value),
                            })
                        }
                    />
                </Field>
                <Field
                    label={t('Médecins max')}
                    hint={t('Vide : illimité')}
                    error={errors.max_doctors}
                >
                    <Input
                        type="number"
                        value={form.max_doctors}
                        onChange={(e) =>
                            setForm({ ...form, max_doctors: e.target.value })
                        }
                    />
                </Field>
                <Field
                    label={t('Utilisateurs max')}
                    hint={t('Vide : illimité')}
                    error={errors.max_users}
                >
                    <Input
                        type="number"
                        value={form.max_users}
                        onChange={(e) =>
                            setForm({ ...form, max_users: e.target.value })
                        }
                    />
                </Field>
                <Field
                    label={t('SMS inclus par mois')}
                    error={errors.sms_per_month}
                >
                    <Input
                        type="number"
                        value={form.sms_per_month}
                        onChange={(e) =>
                            setForm({ ...form, sms_per_month: e.target.value })
                        }
                    />
                </Field>
                <Field
                    label={t('Stockage (Mo)')}
                    hint={t('Vide : illimité')}
                    error={errors.storage_mb}
                >
                    <Input
                        type="number"
                        value={form.storage_mb}
                        onChange={(e) =>
                            setForm({ ...form, storage_mb: e.target.value })
                        }
                    />
                </Field>
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
                {features.map((f) => (
                    <label key={f} className="flex items-center gap-1.5">
                        <input
                            type="checkbox"
                            checked={form.features.includes(f)}
                            onChange={() => toggle(f)}
                        />{' '}
                        {t(FEATURE_LABELS[f] ?? f)}
                    </label>
                ))}
                <label className="flex items-center gap-1.5">
                    <input
                        type="checkbox"
                        checked={form.public}
                        onChange={(e) =>
                            setForm({ ...form, public: e.target.checked })
                        }
                    />{' '}
                    {t('Proposée aux cabinets')}
                </label>
                <label className="flex items-center gap-1.5">
                    <input
                        type="checkbox"
                        checked={form.active}
                        onChange={(e) =>
                            setForm({ ...form, active: e.target.checked })
                        }
                    />{' '}
                    {t('Active')}
                </label>
            </div>
            <div className="mt-3 flex justify-end">
                <Button size="sm" onClick={save}>
                    {plan.id ? t('Enregistrer') : t('Créer la formule')}
                </Button>
            </div>
        </Panel>
    );
}

function PromoForm({ promo }: { promo: Promo }) {
    const t = useT();
    const [form, setForm] = useState({
        code: promo.code,
        percent_off: String(promo.percent_off),
        months: String(promo.months),
        max_uses: promo.max_uses === null ? '' : String(promo.max_uses),
        expires_on: promo.expires_on?.slice(0, 10) ?? '',
        active: promo.active,
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const save = () =>
        router.post(
            '/console/offre/codes',
            {
                id: promo.id,
                code: form.code,
                percent_off: Number(form.percent_off),
                months: Number(form.months),
                max_uses: num(form.max_uses),
                expires_on: form.expires_on || null,
                active: form.active,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setErrors({});
                    if (!promo.id) {
                        setForm({ ...form, code: '' });
                    }
                },
                onError: setErrors,
            },
        );

    return (
        <div className="grid grid-cols-2 items-end gap-2 border-b pb-2 last:border-0 sm:grid-cols-7">
            <Field label={t('Code')} error={errors.code}>
                <Input
                    value={form.code}
                    onChange={(e) =>
                        setForm({ ...form, code: e.target.value.toUpperCase() })
                    }
                />
            </Field>
            <Field label={t('Remise (%)')} error={errors.percent_off}>
                <Input
                    type="number"
                    value={form.percent_off}
                    onChange={(e) =>
                        setForm({ ...form, percent_off: e.target.value })
                    }
                />
            </Field>
            <Field label={t('Pendant (mois)')} error={errors.months}>
                <Input
                    type="number"
                    value={form.months}
                    onChange={(e) =>
                        setForm({ ...form, months: e.target.value })
                    }
                />
            </Field>
            <Field
                label={t('Utilisations max')}
                hint={
                    promo.id
                        ? t(':n utilisé(s)', { n: promo.uses ?? 0 })
                        : undefined
                }
                error={errors.max_uses}
            >
                <Input
                    type="number"
                    value={form.max_uses}
                    onChange={(e) =>
                        setForm({ ...form, max_uses: e.target.value })
                    }
                />
            </Field>
            <Field label={t("Valable jusqu'au")} error={errors.expires_on}>
                <Input
                    type="date"
                    value={form.expires_on}
                    onChange={(e) =>
                        setForm({ ...form, expires_on: e.target.value })
                    }
                />
            </Field>
            <label className="flex h-9 items-center gap-1.5 text-sm">
                <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) =>
                        setForm({ ...form, active: e.target.checked })
                    }
                />{' '}
                {t('Actif')}
            </label>
            <Button
                size="sm"
                variant={promo.id ? 'outline' : 'default'}
                onClick={save}
            >
                {promo.id ? t('Enregistrer') : t('Ajouter le code')}
            </Button>
        </div>
    );
}

Offers.layout = {
    breadcrumbs: [{ title: 'Offre et codes promo', href: '/console/offre' }],
};
