import { Head, Link, router } from '@inertiajs/react';
import { Plus, Printer, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
    Empty,
    Field,
    NativeSelect,
    PageHeader,
    Panel,
    StatusPill,
} from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import { formatDateTime, money, toCents, useTimezone } from '@/lib/format';
import {
    COVERAGE_LABELS,
    INVOICE_STATUS_LABELS,
    METHOD_LABELS,
    useT,
} from '@/lib/i18n';
import type {
    CashSessionInfo,
    InvoiceSummary,
    PerformedAct,
} from '@/types/gesdoc';

type Props = {
    patient: {
        id: number;
        file_number: string;
        full_name: string;
        phone: string | null;
        coverage_type: string;
        coverage_organism: string | null;
        coverage_number: string | null;
    };
    convention: { organism: string; rate: number } | null;
    acts: PerformedAct[];
    openInvoices: InvoiceSummary[];
    session: CashSessionInfo | null;
    discountCapCents: number | null;
    methods: string[];
};

type PayLine = { amount: string; method: string; reference: string };

export default function Checkout({
    patient,
    convention,
    acts,
    openInvoices,
    session,
    discountCapCents,
    methods,
}: Props) {
    const t = useT();
    const tz = useTimezone();
    const can = useCan();
    const [selected, setSelected] = useState<number[]>(acts.map((a) => a.id));
    const [discount, setDiscount] = useState('');
    const [discountReason, setDiscountReason] = useState('');
    const [payLines, setPayLines] = useState<PayLine[]>([]);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const [thirdParty, setThirdParty] = useState(false);

    const subtotal = useMemo(
        () =>
            acts
                .filter((a) => selected.includes(a.id))
                .reduce((s, a) => s + a.total_cents, 0),
        [acts, selected],
    );
    const discountCents = discount ? toCents(discount) : 0;
    const total = Math.max(0, subtotal - discountCents);
    const organismShare =
        thirdParty && convention
            ? Math.round((total * convention.rate) / 100)
            : 0;
    const patientShare = total - organismShare;
    const paying = payLines.reduce(
        (s, p) => s + (p.amount ? toCents(p.amount) : 0),
        0,
    );

    // Default: pay everything in cash, once the cash desk is open.
    const startPayment = () =>
        setPayLines([
            {
                amount: String(patientShare / 100),
                method: 'cash',
                reference: '',
            },
        ]);

    const toggle = (id: number) =>
        setSelected((s) =>
            s.includes(id) ? s.filter((x) => x !== id) : [...s, id],
        );

    const submit = () => {
        setBusy(true);
        router.post(
            `/caisse/patients/${patient.id}/invoices`,
            {
                act_ids: selected,
                discount_cents: discountCents || null,
                discount_reason: discountReason || null,
                third_party: thirdParty,
                payments: payLines
                    .filter((p) => p.amount)
                    .map((p) => ({
                        amount_cents: toCents(p.amount),
                        method: p.method,
                        reference: p.reference || null,
                    })),
            } as never,
            {
                onError: (e) => setErrors(e as Record<string, string>),
                onSuccess: () => {
                    setPayLines([]);
                    setDiscount('');
                    setDiscountReason('');
                    setThirdParty(false);
                    setErrors({});
                },
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <>
            <Head title={`${t('Encaisser')} · ${patient.full_name}`} />
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-4 md:p-5">
                <PageHeader
                    title={<bdi>{patient.full_name}</bdi>}
                    subtitle={`${patient.file_number} · ${t(COVERAGE_LABELS[patient.coverage_type] ?? patient.coverage_type)} ${patient.coverage_organism ?? ''}`}
                    actions={
                        <Button variant="outline" asChild>
                            <Link href="/caisse">
                                {t('Retour à la caisse')}
                            </Link>
                        </Button>
                    }
                />
                {!session && (
                    <p
                        data-tone="waiting"
                        className="rounded-lg border border-s-4 border-(--tone) bg-card px-3 py-2 text-sm font-medium"
                    >
                        {t(
                            "La caisse est fermée : vous pouvez émettre la note d'honoraires, mais pas encaisser.",
                        )}{' '}
                        <Link className="underline" href="/caisse">
                            {t('Ouvrir la caisse')}
                        </Link>
                    </p>
                )}

                <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_400px]">
                    <Panel
                        title={t('Actes à facturer')}
                        flush={acts.length > 0}
                    >
                        {acts.length === 0 ? (
                            <Empty>
                                {t('Aucun acte en attente pour ce patient.')}
                            </Empty>
                        ) : (
                            <ul className="text-sm">
                                {acts.map((a) => (
                                    <li
                                        key={a.id}
                                        className="border-b last:border-0"
                                    >
                                        <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-muted/50 has-checked:bg-accent/40">
                                            <input
                                                type="checkbox"
                                                checked={selected.includes(
                                                    a.id,
                                                )}
                                                onChange={() => toggle(a.id)}
                                            />
                                            <span className="min-w-0 flex-1">
                                                <span className="block font-semibold">
                                                    {a.label}{' '}
                                                    {a.quantity > 1 &&
                                                        `× ${a.quantity}`}
                                                </span>
                                                <span className="block text-xs text-muted-foreground">
                                                    {a.code} · {a.doctor} ·{' '}
                                                    {formatDateTime(
                                                        a.performed_at ?? null,
                                                        tz,
                                                    )}
                                                </span>
                                            </span>
                                            <span className="text-base font-semibold whitespace-nowrap tabular-nums">
                                                {money(a.total_cents)}
                                            </span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {errors.act_ids && (
                            <p className="px-4 py-2 text-sm text-destructive">
                                {errors.act_ids}
                            </p>
                        )}
                    </Panel>

                    <Panel
                        title={t("Note d'honoraires")}
                        className="lg:sticky lg:top-15"
                    >
                        <div className="grid gap-3 text-sm">
                            <Row
                                label={t('Sous-total')}
                                value={money(subtotal)}
                            />
                            <div className="grid grid-cols-2 gap-2">
                                <Field
                                    label={t('Remise (MAD)')}
                                    error={errors.discount_cents}
                                    hint={
                                        discountCapCents !== null
                                            ? t(
                                                  'Plafond sans validation du médecin : :cap',
                                                  {
                                                      cap: money(
                                                          discountCapCents,
                                                      ),
                                                  },
                                              )
                                            : undefined
                                    }
                                >
                                    <Input
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        value={discount}
                                        onChange={(e) =>
                                            setDiscount(e.target.value)
                                        }
                                    />
                                </Field>
                                <Field
                                    label={t('Motif')}
                                    error={errors.discount_reason}
                                    required={discountCents > 0}
                                >
                                    <Input
                                        value={discountReason}
                                        onChange={(e) =>
                                            setDiscountReason(e.target.value)
                                        }
                                        disabled={!discountCents}
                                    />
                                </Field>
                            </div>
                            <Row
                                label={t('Total')}
                                value={money(total)}
                                strong={!thirdParty}
                            />
                            {convention && (
                                <div className="grid gap-1 rounded-md border p-2">
                                    <label className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={thirdParty}
                                            onChange={(e) => {
                                                setThirdParty(e.target.checked);
                                                setPayLines([]);
                                            }}
                                        />
                                        {t('Tiers payant :organism (:rate %)', {
                                            organism: convention.organism,
                                            rate: String(convention.rate),
                                        })}
                                    </label>
                                    {thirdParty && !patient.coverage_number && (
                                        <p className="text-xs text-destructive">
                                            {t(
                                                "Renseignez le numéro d'immatriculation du patient avant le tiers payant.",
                                            )}
                                        </p>
                                    )}
                                    {thirdParty && (
                                        <Row
                                            label={t('Part organisme')}
                                            value={money(organismShare)}
                                        />
                                    )}
                                    {errors.third_party && (
                                        <p className="text-xs text-destructive">
                                            {errors.third_party}
                                        </p>
                                    )}
                                </div>
                            )}
                            {thirdParty && (
                                <Row
                                    label={t('Reste à charge du patient')}
                                    value={money(patientShare)}
                                    strong
                                />
                            )}

                            {session && can('billing.write') && (
                                <div className="grid gap-2 border-t pt-3">
                                    {payLines.length === 0 ? (
                                        <Button
                                            variant="outline"
                                            onClick={startPayment}
                                            disabled={!selected.length}
                                        >
                                            {t('Encaisser maintenant')}
                                        </Button>
                                    ) : (
                                        <>
                                            {payLines.map((p, i) => (
                                                <div
                                                    key={i}
                                                    className="grid grid-cols-[1fr_1fr_auto] gap-2"
                                                >
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        min={0}
                                                        aria-label={t(
                                                            'Montant',
                                                        )}
                                                        value={p.amount}
                                                        onChange={(e) =>
                                                            setPayLines(
                                                                payLines.map(
                                                                    (x, j) =>
                                                                        j === i
                                                                            ? {
                                                                                  ...x,
                                                                                  amount: e
                                                                                      .target
                                                                                      .value,
                                                                              }
                                                                            : x,
                                                                ),
                                                            )
                                                        }
                                                    />
                                                    <NativeSelect
                                                        aria-label={t(
                                                            'Mode de paiement',
                                                        )}
                                                        value={p.method}
                                                        onChange={(e) =>
                                                            setPayLines(
                                                                payLines.map(
                                                                    (x, j) =>
                                                                        j === i
                                                                            ? {
                                                                                  ...x,
                                                                                  method: e
                                                                                      .target
                                                                                      .value,
                                                                              }
                                                                            : x,
                                                                ),
                                                            )
                                                        }
                                                    >
                                                        {methods.map((m) => (
                                                            <option
                                                                key={m}
                                                                value={m}
                                                            >
                                                                {t(
                                                                    METHOD_LABELS[
                                                                        m
                                                                    ] ?? m,
                                                                )}
                                                            </option>
                                                        ))}
                                                    </NativeSelect>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        title={t('Supprimer')}
                                                        aria-label={t(
                                                            'Supprimer',
                                                        )}
                                                        onClick={() =>
                                                            setPayLines(
                                                                payLines.filter(
                                                                    (_, j) =>
                                                                        j !== i,
                                                                ),
                                                            )
                                                        }
                                                    >
                                                        <Trash2 className="size-4" />
                                                    </Button>
                                                    {p.method !== 'cash' && (
                                                        <Input
                                                            className="col-span-3"
                                                            placeholder={t(
                                                                'Référence (n° de chèque, transaction…)',
                                                            )}
                                                            value={p.reference}
                                                            onChange={(e) =>
                                                                setPayLines(
                                                                    payLines.map(
                                                                        (
                                                                            x,
                                                                            j,
                                                                        ) =>
                                                                            j ===
                                                                            i
                                                                                ? {
                                                                                      ...x,
                                                                                      reference:
                                                                                          e
                                                                                              .target
                                                                                              .value,
                                                                                  }
                                                                                : x,
                                                                    ),
                                                                )
                                                            }
                                                        />
                                                    )}
                                                </div>
                                            ))}
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="justify-self-start"
                                                onClick={() =>
                                                    setPayLines([
                                                        ...payLines,
                                                        {
                                                            amount: String(
                                                                Math.max(
                                                                    0,
                                                                    patientShare -
                                                                        paying,
                                                                ) / 100,
                                                            ),
                                                            method: 'card',
                                                            reference: '',
                                                        },
                                                    ])
                                                }
                                            >
                                                <Plus className="size-4" />{' '}
                                                {t('Paiement mixte')}
                                            </Button>
                                            <Row
                                                label={t('Encaissé')}
                                                value={money(paying)}
                                            />
                                            <Row
                                                label={t('Reste dû')}
                                                value={money(
                                                    Math.max(
                                                        0,
                                                        patientShare - paying,
                                                    ),
                                                )}
                                            />
                                        </>
                                    )}
                                    {errors.payments && (
                                        <p className="text-destructive">
                                            {errors.payments}
                                        </p>
                                    )}
                                </div>
                            )}
                            <Button
                                size="lg"
                                disabled={!selected.length || busy}
                                onClick={submit}
                            >
                                <Printer className="size-4" />{' '}
                                {paying > 0
                                    ? t('Émettre et encaisser')
                                    : t("Émettre la note d'honoraires")}
                            </Button>
                        </div>
                    </Panel>
                </div>

                {openInvoices.length > 0 && (
                    <Panel title={t('Notes non soldées')} flush>
                        <ul className="gd-rows text-sm">
                            {openInvoices.map((i) => (
                                <OpenInvoice
                                    key={i.id}
                                    invoice={i}
                                    session={session}
                                    methods={methods}
                                />
                            ))}
                        </ul>
                    </Panel>
                )}
            </div>
        </>
    );
}

function OpenInvoice({
    invoice,
    session,
    methods,
}: {
    invoice: InvoiceSummary;
    session: CashSessionInfo | null;
    methods: string[];
}) {
    const t = useT();
    const tz = useTimezone();
    const can = useCan();
    const [amount, setAmount] = useState(String(invoice.due_cents / 100));
    const [method, setMethod] = useState('cash');
    const [error, setError] = useState<string | null>(null);

    return (
        <li>
            <div className="min-w-52 flex-1">
                <div className="font-semibold">
                    {invoice.number}{' '}
                    <StatusPill
                        status={invoice.status}
                        label={t(
                            INVOICE_STATUS_LABELS[invoice.status] ??
                                invoice.status,
                        )}
                    />
                </div>
                <div className="text-xs text-muted-foreground">
                    {formatDateTime(invoice.issued_at, tz)} · {t('total')}{' '}
                    {money(invoice.total_cents)} · {t('reste')}{' '}
                    {money(invoice.due_cents)}
                </div>
            </div>
            <Button size="sm" variant="ghost" asChild>
                <a
                    href={`/factures/${invoice.id}/print`}
                    target="_blank"
                    rel="noreferrer"
                >
                    <Printer className="size-4" /> {t('Imprimer')}
                </a>
            </Button>
            {session && can('billing.write') && (
                <>
                    <Input
                        className="w-28"
                        type="number"
                        step="0.01"
                        aria-label={t('Montant')}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                    />
                    <NativeSelect
                        className="w-36"
                        aria-label={t('Mode de paiement')}
                        value={method}
                        onChange={(e) => setMethod(e.target.value)}
                    >
                        {methods.map((m) => (
                            <option key={m} value={m}>
                                {t(METHOD_LABELS[m] ?? m)}
                            </option>
                        ))}
                    </NativeSelect>
                    <Button
                        size="sm"
                        onClick={() =>
                            router.post(
                                `/factures/${invoice.id}/payments`,
                                { amount_cents: toCents(amount), method },
                                {
                                    preserveScroll: true,
                                    onError: (e) =>
                                        setError(Object.values(e)[0] as string),
                                },
                            )
                        }
                    >
                        {t('Encaisser')}
                    </Button>
                </>
            )}
            {error && (
                <p className="w-full text-sm text-destructive">{error}</p>
            )}
        </li>
    );
}

function Row({
    label,
    value,
    strong,
}: {
    label: string;
    value: string;
    strong?: boolean;
}) {
    return (
        <div
            className={`flex items-baseline justify-between gap-2 ${strong ? 'rounded-md bg-accent px-3 py-2 text-lg font-bold text-accent-foreground' : ''}`}
        >
            <span>{label}</span>
            <span className="tabular-nums">{value}</span>
        </div>
    );
}

Checkout.layout = {
    breadcrumbs: [
        { title: 'Caisse', href: '/caisse' },
        { title: 'Encaisser', href: '#' },
    ],
};
