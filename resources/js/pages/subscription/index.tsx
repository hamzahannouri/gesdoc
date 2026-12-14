import { Head, router } from '@inertiajs/react';
import { Check, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Empty, Field, PageHeader, Panel } from '@/components/gesdoc/fields';
import { Pill } from '@/components/gesdoc/pill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDate, money, useTimezone } from '@/lib/format';
import { HttpError, postJson } from '@/lib/http';
import { useT } from '@/lib/i18n';

type Offer = {
    id: number;
    code: string;
    name: string;
    monthly_price_cents: number | null;
    yearly_price_cents: number | null;
    max_doctors: number | null;
    max_users: number | null;
    sms_per_month: number;
    storage_mb: number | null;
    features: string[];
};
type Invoice = {
    id: number;
    number: string;
    label: string;
    total_cents: number;
    status: 'due' | 'pending' | 'paid' | 'void';
    payment_method: string | null;
    payment_reference: string | null;
    period_start: string;
    period_end: string;
    created_at: string;
    paid_at: string | null;
};
type Quote = {
    kind: 'new' | 'upgrade' | 'switch' | 'scheduled';
    amount_cents: number;
    discount_cents: number;
    tax_cents: number;
    total_cents: number;
    effective_on?: string;
    period_end?: string;
    credit_cents?: number;
};
type Props = {
    canManage: boolean;
    subscription: {
        status: string;
        plan: Offer | null;
        next_plan: { id: number; name: string } | null;
        next_cycle: string | null;
        cycle: 'monthly' | 'yearly';
        trial_ends_at: string | null;
        period_ends_at: string | null;
        cancelled_at: string | null;
        status_changed_at: string | null;
        pilot: boolean;
        read_only_days: number;
        export_days: number;
    };
    usage: {
        users: number;
        doctors: number;
        storage_bytes: number;
        sms_month: number;
        sms_credits: number;
        storage_limit_mb: number | null;
        max_users: number | null;
        max_doctors: number | null;
    } | null;
    plans: Offer[];
    invoices: Invoice[];
    paymentMethods: string[];
    transfer: { holder: string; bank: string; rib: string };
    vatRate: number;
};

const STATUS: Record<
    string,
    [string, 'green' | 'amber' | 'red' | 'gray' | 'blue']
> = {
    active: ['Actif', 'green'],
    trial: ["En période d'essai", 'blue'],
    read_only: ['Lecture seule', 'red'],
    suspended: ['Suspendu', 'red'],
    cancelled: ['Abonnement terminé', 'amber'],
    closed: ['Fermé', 'gray'],
};
const FEATURES: Record<string, string> = {
    sms_reminders: 'Rappels SMS et WhatsApp',
    amo: 'Feuilles de soins et tiers payant',
    advanced_stats: 'Statistiques et exports comptables',
};
const INVOICE_STATUS: Record<
    Invoice['status'],
    [string, 'green' | 'amber' | 'red' | 'gray']
> = {
    due: ['À payer', 'amber'],
    pending: ['Virement en vérification', 'amber'],
    paid: ['Payée', 'green'],
    void: ['Annulée', 'gray'],
};

function quota(value: number | null, unit = ''): string {
    return value === null ? '∞' : `${value}${unit}`;
}

/** SP-04 and SP-05. */
export default function Subscription(props: Props) {
    const t = useT();
    const tz = useTimezone();
    const s = props.subscription;
    const [status, tone] = STATUS[s.status] ?? [s.status, 'gray'];

    if (!props.canManage) {
        return (
            <>
                <Head title={t('Abonnement')} />
                <div className="flex flex-col gap-4 p-4">
                    <PageHeader title={t('Abonnement du cabinet')} />
                    <Panel>
                        <p className="text-sm">
                            <Pill tone={tone}>{t(status)}</Pill>{' '}
                            {[
                                'read_only',
                                'suspended',
                                'closed',
                                'cancelled',
                            ].includes(s.status)
                                ? t(
                                      "L'abonnement du cabinet est à renouveler. Le médecin titulaire peut le faire depuis cette page.",
                                  )
                                : t(
                                      "L'abonnement est géré par le médecin titulaire du cabinet.",
                                  )}
                        </p>
                    </Panel>
                </div>
            </>
        );
    }

    const due = props.invoices.filter(
        (i) => i.status === 'due' || i.status === 'pending',
    );

    return (
        <>
            <Head title={t('Abonnement')} />
            <div className="flex flex-col gap-4 p-4">
                <PageHeader title={t('Abonnement du cabinet')} />
                <div className="grid gap-4 lg:grid-cols-3">
                    <Panel title={t('Votre formule')} className="lg:col-span-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-lg font-semibold">
                                {s.pilot
                                    ? t('Cabinet pilote')
                                    : (s.plan?.name ?? '—')}
                            </span>
                            <Pill tone={tone}>{t(status)}</Pill>
                            {!s.pilot && s.status === 'active' && (
                                <span className="text-sm text-muted-foreground">
                                    {s.cycle === 'yearly'
                                        ? t('Facturation annuelle')
                                        : t('Facturation mensuelle')}
                                </span>
                            )}
                        </div>
                        <div className="mt-2 grid gap-1 text-sm text-muted-foreground">
                            {s.pilot && (
                                <p>
                                    {t(
                                        "Conditions du cabinet pilote : tous les modules, sans quota, selon l'accord écrit.",
                                    )}
                                </p>
                            )}
                            {s.status === 'trial' && s.trial_ends_at && (
                                <p>
                                    {t(
                                        "Essai gratuit jusqu'au :d. Choisissez une formule avant cette date pour continuer sans interruption.",
                                        { d: formatDate(s.trial_ends_at, tz) },
                                    )}
                                </p>
                            )}
                            {s.status === 'active' &&
                                s.period_ends_at &&
                                !s.cancelled_at && (
                                    <p>
                                        {t('Prochaine échéance : :d.', {
                                            d: formatDate(s.period_ends_at, tz),
                                        })}
                                    </p>
                                )}
                            {s.status === 'active' &&
                                s.cancelled_at &&
                                s.period_ends_at && (
                                    <p>
                                        {t(
                                            "Résilié : l'abonnement reste actif jusqu'au :d.",
                                            {
                                                d: formatDate(
                                                    s.period_ends_at,
                                                    tz,
                                                ),
                                            },
                                        )}
                                    </p>
                                )}
                            {s.next_plan && (
                                <p>
                                    {t(
                                        'À la prochaine échéance : formule :p.',
                                        { p: s.next_plan.name },
                                    )}
                                </p>
                            )}
                            {s.status === 'read_only' && (
                                <p>
                                    {t(
                                        'Le cabinet est en lecture seule. Sans formule, il sera suspendu :n jours après le passage en lecture seule.',
                                        { n: s.read_only_days },
                                    )}
                                </p>
                            )}
                            {s.status === 'cancelled' && (
                                <p>
                                    {t(
                                        'Vos données restent exportables pendant :n jours (Paramètres du cabinet, Export des données).',
                                        { n: s.export_days },
                                    )}
                                </p>
                            )}
                            {s.status === 'suspended' && (
                                <p>
                                    {t(
                                        'Le compte est suspendu. Réglez la facture en attente ou contactez GesDoc.',
                                    )}
                                </p>
                            )}
                        </div>
                        {props.usage && (
                            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <Usage
                                    label={t('Utilisateurs')}
                                    value={`${props.usage.users} / ${quota(props.usage.max_users)}`}
                                />
                                <Usage
                                    label={t('Médecins')}
                                    value={`${props.usage.doctors} / ${quota(props.usage.max_doctors)}`}
                                />
                                <Usage
                                    label={t('Stockage')}
                                    value={`${(props.usage.storage_bytes / 1024 / 1024 / 1024).toFixed(2)} / ${props.usage.storage_limit_mb === null ? '∞' : (props.usage.storage_limit_mb / 1024).toFixed(0)} ${t('Go')}`}
                                />
                                <Usage
                                    label={t('SMS ce mois / solde')}
                                    value={`${props.usage.sms_month} / ${props.usage.sms_credits}`}
                                />
                            </div>
                        )}
                        {!s.pilot && s.status === 'active' && (
                            <div className="mt-4 flex justify-end">
                                {s.cancelled_at ? (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            router.post(
                                                '/abonnement/reprendre',
                                                {},
                                                { preserveScroll: true },
                                            )
                                        }
                                    >
                                        {t('Annuler la résiliation')}
                                    </Button>
                                ) : (
                                    <CancelButton />
                                )}
                            </div>
                        )}
                        {!s.pilot && s.status === 'trial' && (
                            <div className="mt-4 flex justify-end">
                                <CancelButton trial />
                            </div>
                        )}
                    </Panel>
                    <Panel title={t('Factures à régler')}>
                        {due.length === 0 ? (
                            <Empty>{t('Aucune facture en attente.')}</Empty>
                        ) : (
                            due.map((i) => (
                                <PayInvoice
                                    key={i.id}
                                    invoice={i}
                                    methods={props.paymentMethods}
                                    transfer={props.transfer}
                                />
                            ))
                        )}
                    </Panel>
                </div>

                {!s.pilot && <PlanPicker props={props} />}

                <Panel title={t('Historique des factures GesDoc')}>
                    {props.invoices.length === 0 ? (
                        <Empty>{t('Aucune facture pour le moment.')}</Empty>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="text-start text-xs text-muted-foreground">
                                    <tr>
                                        <th className="py-1 text-start">
                                            {t('Numéro')}
                                        </th>
                                        <th className="text-start">
                                            {t('Objet')}
                                        </th>
                                        <th className="text-start">
                                            {t('Période')}
                                        </th>
                                        <th className="text-end">
                                            {t('Total TTC')}
                                        </th>
                                        <th className="text-start">
                                            {t('Statut')}
                                        </th>
                                        <th />
                                    </tr>
                                </thead>
                                <tbody>
                                    {props.invoices.map((i) => {
                                        const [label, tone] =
                                            INVOICE_STATUS[i.status];

                                        return (
                                            <tr key={i.id} className="border-t">
                                                <td className="py-1.5 font-mono text-xs">
                                                    {i.number}
                                                </td>
                                                <td>{i.label}</td>
                                                <td className="text-xs">
                                                    {t('du :a au :b', {
                                                        a: formatDate(
                                                            i.period_start,
                                                            tz,
                                                        ),
                                                        b: formatDate(
                                                            i.period_end,
                                                            tz,
                                                        ),
                                                    })}
                                                </td>
                                                <td className="text-end">
                                                    {money(i.total_cents)}
                                                </td>
                                                <td>
                                                    <Pill tone={tone}>
                                                        {t(label)}
                                                    </Pill>
                                                </td>
                                                <td className="text-end">
                                                    <a
                                                        href={`/abonnement/factures/${i.id}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 text-xs underline"
                                                    >
                                                        <Printer className="size-3.5" />{' '}
                                                        {t('Imprimer')}
                                                    </a>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Panel>
            </div>
        </>
    );
}

function Usage({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-lg border p-2">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="font-medium">{value}</div>
        </div>
    );
}

function CancelButton({ trial = false }: { trial?: boolean }) {
    const t = useT();

    return (
        <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={() => {
                const message = trial
                    ? t(
                          "Arrêter l'essai maintenant ? Le cabinet passera en lecture seule, avec ses données exportables.",
                      )
                    : t(
                          "Résilier l'abonnement ? Il restera actif jusqu'à la fin de la période payée, puis les données resteront exportables.",
                      );
                if (window.confirm(message)) {
                    router.post(
                        '/abonnement/resilier',
                        {},
                        { preserveScroll: true },
                    );
                }
            }}
        >
            {trial ? t("Arrêter l'essai") : t("Résilier l'abonnement")}
        </Button>
    );
}

function PlanPicker({ props }: { props: Props }) {
    const t = useT();
    const tz = useTimezone();
    const s = props.subscription;
    const paid = s.status === 'active' && !!s.period_ends_at;
    const [cycle, setCycle] = useState<'monthly' | 'yearly'>(
        s.cycle ?? 'monthly',
    );
    const [planId, setPlanId] = useState<number | null>(null);
    const [promo, setPromo] = useState('');
    const [quote, setQuote] = useState<Quote | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (planId === null) {
            return;
        }
        let cancelled = false;
        setError(null);
        postJson<Quote>('/abonnement/devis', {
            plan_id: planId,
            cycle,
            promo_code: promo || null,
        })
            .then((q) => !cancelled && setQuote(q))
            .catch((e) => {
                if (!cancelled) {
                    setQuote(null);
                    setError(
                        e instanceof HttpError
                            ? e.firstError()
                            : t('Calcul impossible.'),
                    );
                }
            });

        return () => {
            cancelled = true;
        };
    }, [planId, cycle, promo, t]);

    const confirm = () => {
        setBusy(true);
        router.post(
            '/abonnement/formule',
            { plan_id: planId, cycle, promo_code: promo || null },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setPlanId(null);
                    setQuote(null);
                    setPromo('');
                },
                onError: (e) => setError(Object.values(e)[0] ?? null),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <Panel
            title={t('Changer de formule')}
            actions={
                <div className="flex rounded-lg border p-0.5 text-sm">
                    {(['monthly', 'yearly'] as const).map((c) => (
                        <button
                            key={c}
                            type="button"
                            onClick={() => setCycle(c)}
                            className={`rounded-md px-3 py-1 ${cycle === c ? 'bg-primary text-primary-foreground' : ''}`}
                        >
                            {c === 'monthly'
                                ? t('Mensuel')
                                : t('Annuel (2 mois offerts)')}
                        </button>
                    ))}
                </div>
            }
        >
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {props.plans.map((p) => {
                    const current =
                        paid && s.plan?.id === p.id && s.cycle === cycle;

                    return (
                        <button
                            key={p.id}
                            type="button"
                            disabled={current}
                            onClick={() => setPlanId(p.id)}
                            className={`rounded-xl border p-4 text-start transition ${planId === p.id ? 'border-primary ring-2 ring-primary/30' : 'hover:border-primary/50'} disabled:opacity-60`}
                        >
                            <div className="flex items-center justify-between">
                                <span className="font-semibold">{p.name}</span>
                                {current && (
                                    <Pill tone="green">
                                        {t('Formule actuelle')}
                                    </Pill>
                                )}
                            </div>
                            <div className="mt-1 text-2xl font-semibold">
                                {money(
                                    cycle === 'yearly'
                                        ? p.yearly_price_cents
                                        : p.monthly_price_cents,
                                )}
                                <span className="text-sm font-normal text-muted-foreground">
                                    {' '}
                                    {t('HT')} /{' '}
                                    {cycle === 'yearly' ? t('an') : t('mois')}
                                </span>
                            </div>
                            <ul className="mt-3 grid gap-1 text-sm">
                                <li>
                                    {t(':n médecin(s), :u utilisateur(s)', {
                                        n: quota(p.max_doctors),
                                        u: quota(p.max_users),
                                    })}
                                </li>
                                <li>
                                    {t('Stockage : :g Go', {
                                        g:
                                            p.storage_mb === null
                                                ? '∞'
                                                : Math.round(
                                                      p.storage_mb / 1024,
                                                  ),
                                    })}
                                </li>
                                <li>
                                    {p.sms_per_month > 0
                                        ? t(':n SMS inclus par mois', {
                                              n: p.sms_per_month,
                                          })
                                        : t('Rappels par e-mail')}
                                </li>
                                {Object.entries(FEATURES).map(
                                    ([key, label]) => (
                                        <li
                                            key={key}
                                            className={
                                                p.features.includes(key)
                                                    ? ''
                                                    : 'text-muted-foreground line-through'
                                            }
                                        >
                                            {p.features.includes(key) && (
                                                <Check className="me-1 inline size-3.5 text-green-600" />
                                            )}
                                            {t(label)}
                                        </li>
                                    ),
                                )}
                            </ul>
                        </button>
                    );
                })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
                {t(
                    'Cabinet de plus de 3 médecins : contactez-nous pour un devis.',
                )}
            </p>
            {planId !== null && (
                <div className="mt-4 grid gap-3 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-[1fr_auto] sm:items-end">
                    <div className="grid gap-2">
                        {!paid && (
                            <Field
                                label={t('Code promotionnel')}
                                className="max-w-xs"
                            >
                                <Input
                                    value={promo}
                                    onChange={(e) =>
                                        setPromo(e.target.value.toUpperCase())
                                    }
                                />
                            </Field>
                        )}
                        {error && <p className="text-destructive">{error}</p>}
                        {quote && quote.kind === 'scheduled' && (
                            <p>
                                {t(
                                    'Le changement prendra effet à la prochaine échéance, le :d. Rien à payer maintenant.',
                                    { d: formatDate(quote.effective_on, tz) },
                                )}
                            </p>
                        )}
                        {quote && quote.kind !== 'scheduled' && (
                            <div className="grid gap-0.5">
                                {quote.kind === 'upgrade' && (
                                    <p>
                                        {t(
                                            'Passage immédiat, calculé au prorata des jours restants.',
                                        )}
                                    </p>
                                )}
                                {quote.kind === 'switch' && (
                                    <p>
                                        {t(
                                            "Une nouvelle année commence aujourd'hui ; les jours non utilisés du mois sont déduits (:c).",
                                            {
                                                c: money(
                                                    quote.credit_cents ?? 0,
                                                ),
                                            },
                                        )}
                                    </p>
                                )}
                                <p>
                                    {t('Montant HT : :a', {
                                        a: money(quote.amount_cents),
                                    })}
                                    {quote.discount_cents > 0 &&
                                        ` · ${t('Remise : :d', { d: money(quote.discount_cents) })}`}
                                </p>
                                <p>
                                    {t('TVA :r % : :v', {
                                        r: props.vatRate,
                                        v: money(quote.tax_cents),
                                    })}
                                </p>
                                <p className="font-semibold">
                                    {t('Total TTC : :v', {
                                        v: money(quote.total_cents),
                                    })}
                                </p>
                            </div>
                        )}
                    </div>
                    <Button onClick={confirm} disabled={!quote || busy}>
                        {quote?.kind === 'scheduled'
                            ? t('Programmer le changement')
                            : t('Créer la facture')}
                    </Button>
                </div>
            )}
        </Panel>
    );
}

function PayInvoice({
    invoice,
    methods,
    transfer,
}: {
    invoice: Invoice;
    methods: string[];
    transfer: Props['transfer'];
}) {
    const t = useT();
    const [reference, setReference] = useState(invoice.payment_reference ?? '');
    const [busy, setBusy] = useState(false);
    const pay = (method: string) => {
        setBusy(true);
        router.post(
            `/abonnement/factures/${invoice.id}/payer`,
            { method, reference: method === 'transfer' ? reference : null },
            { preserveScroll: true, onFinish: () => setBusy(false) },
        );
    };

    return (
        <div className="grid gap-2 border-b pb-3 text-sm last:border-0">
            <div className="flex justify-between">
                <span className="font-mono text-xs">{invoice.number}</span>
                <span className="font-semibold">
                    {money(invoice.total_cents)}
                </span>
            </div>
            <p className="text-xs text-muted-foreground">{invoice.label}</p>
            {invoice.status === 'pending' ? (
                <p className="text-xs">
                    {t(
                        'Virement signalé (référence :r), en attente de confirmation.',
                        { r: invoice.payment_reference ?? '—' },
                    )}
                </p>
            ) : (
                <>
                    {methods.includes('card') && (
                        <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => pay('card')}
                        >
                            {t('Payer par carte')}
                        </Button>
                    )}
                    <div className="rounded-md border p-2 text-xs">
                        <p className="font-medium">{t('Virement bancaire')}</p>
                        <p>{t('Titulaire : :h', { h: transfer.holder })}</p>
                        <p>{t('Banque : :b', { b: transfer.bank })}</p>
                        <p dir="ltr">RIB : {transfer.rib}</p>
                        <p>
                            {t(
                                'Indiquez le numéro :n dans le motif du virement.',
                                { n: invoice.number },
                            )}
                        </p>
                        <div className="mt-2 flex gap-2">
                            <Input
                                className="h-8"
                                placeholder={t('Référence du virement')}
                                value={reference}
                                onChange={(e) => setReference(e.target.value)}
                            />
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={busy || reference.trim() === ''}
                                onClick={() => pay('transfer')}
                            >
                                {t("J'ai fait le virement")}
                            </Button>
                        </div>
                    </div>
                    {!methods.includes('card') && (
                        <p className="text-xs text-muted-foreground">
                            {t('Le paiement par carte arrive prochainement.')}
                        </p>
                    )}
                </>
            )}
        </div>
    );
}

Subscription.layout = {
    breadcrumbs: [{ title: 'Abonnement', href: '/abonnement' }],
};
