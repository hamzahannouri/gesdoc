import { Head, useForm } from '@inertiajs/react';
import { Field, PageHeader, Panel } from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toCents } from '@/lib/format';
import { useT } from '@/lib/i18n';
import type { ModuleOption } from './cabinets/create';
import { ModulePicker } from './cabinets/create';

type Plan = {
    id: number;
    code: string;
    name: string;
    price_monthly_cents: number;
    price_yearly_cents: number;
    max_users: number | null;
    storage_limit_mb: number | null;
    modules: string[] | null;
    is_active: boolean;
    subscriptions_count: number;
};

export default function PlatformPlans({
    plans,
    modules,
}: {
    plans: Plan[];
    modules: ModuleOption[];
}) {
    const t = useT();

    return (
        <>
            <Head title={t("Plans d'abonnement")} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader
                    title={t("Plans d'abonnement")}
                    subtitle={t(
                        "Le nombre de comptes limite les utilisateurs actifs d'un cabinet. Un changement de prix ne touche pas les paiements déjà enregistrés.",
                    )}
                />
                {plans.map((p) => (
                    <PlanForm key={p.id} plan={p} modules={modules} />
                ))}
                <PlanForm plan={null} modules={modules} />
            </div>
        </>
    );
}

function PlanForm({
    plan,
    modules,
}: {
    plan: Plan | null;
    modules: ModuleOption[];
}) {
    const t = useT();
    const form = useForm({
        code: plan?.code ?? '',
        name: plan?.name ?? '',
        monthly: plan ? String(plan.price_monthly_cents / 100) : '',
        yearly: plan ? String(plan.price_yearly_cents / 100) : '',
        max_users: plan?.max_users ?? '',
        storage_gb: plan?.storage_limit_mb
            ? String(plan.storage_limit_mb / 1024)
            : '',
        modules: plan?.modules ?? [],
        is_active: plan?.is_active ?? true,
    });

    return (
        <Panel
            title={
                plan
                    ? `${plan.name} · ${t(':n cabinet(s)', { n: plan.subscriptions_count })}`
                    : t('Nouveau plan')
            }
        >
            <form
                className="grid gap-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.transform((d) => ({
                        id: plan?.id,
                        code: d.code,
                        name: d.name,
                        price_monthly_cents: toCents(d.monthly),
                        price_yearly_cents: toCents(d.yearly),
                        max_users:
                            d.max_users === '' ? null : Number(d.max_users),
                        storage_limit_mb:
                            d.storage_gb === ''
                                ? null
                                : Math.round(
                                      parseFloat(
                                          d.storage_gb.replace(',', '.'),
                                      ) * 1024,
                                  ),
                        modules: d.modules,
                        is_active: d.is_active,
                    }));
                    form.post('/plateforme/plans', {
                        preserveScroll: true,
                        onSuccess: () => !plan && form.reset(),
                    });
                }}
            >
                <div className="grid gap-3 sm:grid-cols-6">
                    <Field label={t('Code')} error={form.errors.code} required>
                        <Input
                            dir="ltr"
                            value={form.data.code}
                            onChange={(e) =>
                                form.setData('code', e.target.value)
                            }
                        />
                    </Field>
                    <Field label={t('Nom')} error={form.errors.name} required>
                        <Input
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                        />
                    </Field>
                    <Field
                        label={t('Prix mensuel (MAD)')}
                        error={
                            (form.errors as Record<string, string | undefined>)
                                .price_monthly_cents
                        }
                        required
                    >
                        <Input
                            inputMode="decimal"
                            dir="ltr"
                            value={form.data.monthly}
                            onChange={(e) =>
                                form.setData('monthly', e.target.value)
                            }
                        />
                    </Field>
                    <Field
                        label={t('Prix annuel (MAD)')}
                        error={
                            (form.errors as Record<string, string | undefined>)
                                .price_yearly_cents
                        }
                        required
                    >
                        <Input
                            inputMode="decimal"
                            dir="ltr"
                            value={form.data.yearly}
                            onChange={(e) =>
                                form.setData('yearly', e.target.value)
                            }
                        />
                    </Field>
                    <Field
                        label={t('Comptes max (vide = illimité)')}
                        error={form.errors.max_users}
                    >
                        <Input
                            type="number"
                            min={1}
                            value={form.data.max_users}
                            onChange={(e) =>
                                form.setData(
                                    'max_users',
                                    e.target.value === ''
                                        ? ''
                                        : Number(e.target.value),
                                )
                            }
                        />
                    </Field>
                    <Field
                        label={t('Stockage (Go)')}
                        error={
                            (form.errors as Record<string, string | undefined>)
                                .storage_limit_mb
                        }
                    >
                        <Input
                            inputMode="decimal"
                            dir="ltr"
                            value={form.data.storage_gb}
                            onChange={(e) =>
                                form.setData('storage_gb', e.target.value)
                            }
                        />
                    </Field>
                </div>
                <ModulePicker
                    modules={modules}
                    included={[]}
                    value={form.data.modules}
                    onChange={(v) => form.setData('modules', v)}
                />
                <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={form.data.is_active}
                            onChange={(e) =>
                                form.setData('is_active', e.target.checked)
                            }
                        />
                        {t('Proposé aux nouveaux cabinets')}
                    </label>
                    <Button type="submit" disabled={form.processing}>
                        {plan ? t('Enregistrer') : t('Créer le plan')}
                    </Button>
                </div>
            </form>
        </Panel>
    );
}
