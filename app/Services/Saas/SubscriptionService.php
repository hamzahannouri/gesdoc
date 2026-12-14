<?php

namespace App\Services\Saas;

use App\Models\Cabinet;
use App\Models\Plan;
use App\Models\PromoCode;
use App\Models\SubscriptionInvoice;
use App\Services\Audit;
use App\Services\Reminders\ReminderService;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Section 4.13 and chapter 8: trial, plan changes, GesDoc's invoices and the account lifecycle.
 *
 * Statuses: trial, active, read_only (trial over or renewal unpaid), suspended,
 * cancelled (subscription ended, export allowed, RG-SP-02) and closed (to delete, never automatically).
 */
class SubscriptionService
{
    public const TZ = 'Africa/Casablanca';

    public function __construct(private CurrentCabinet $current) {}

    public static function months(string $cycle): int
    {
        return $cycle === 'yearly' ? 12 : 1;
    }

    public function hasPaidPeriod(Cabinet $cabinet): bool
    {
        return $cabinet->status === 'active' && $cabinet->plan_id !== null
            && $cabinet->period_ends_at !== null && $cabinet->period_ends_at->isFuture();
    }

    public function findPromo(?string $code): ?PromoCode
    {
        if ($code === null || trim($code) === '') {
            return null;
        }
        $promo = PromoCode::query()->where('code', mb_strtoupper(trim($code)))->first();
        if (! $promo || ! $promo->usable()) {
            throw ValidationException::withMessages(['promo_code' => __('Ce code promotionnel n\'est pas valable.')]);
        }

        return $promo;
    }

    /**
     * What a change of plan or cycle costs now (RG-COM-02, RG-COM-04).
     *
     * @return array<string,mixed>
     */
    public function quote(Cabinet $cabinet, Plan $plan, string $cycle, ?PromoCode $promo = null): array
    {
        if (! $plan->active || $plan->monthly_price_cents === null) {
            throw ValidationException::withMessages(['plan_id' => __('Cette formule est sur devis : contactez-nous.')]);
        }
        $today = CarbonImmutable::now(self::TZ)->startOfDay();
        $price = $plan->priceFor($cycle);

        if (! $this->hasPaidPeriod($cabinet)) {
            $end = $today->addMonths(self::months($cycle))->subDay();

            return $this->priced([
                'kind' => 'new', 'plan_id' => $plan->id, 'cycle' => $cycle,
                'label' => __('Abonnement :plan, :cycle', ['plan' => $plan->name, 'cycle' => $this->cycleLabel($cycle)]),
                'period_start' => $today->toDateString(), 'period_end' => $end->toDateString(),
                'amount_cents' => $price,
            ], $promo, self::months($cycle));
        }

        $currentPlan = $cabinet->plan;
        if ($currentPlan->id === $plan->id && $cabinet->billing_cycle === $cycle) {
            throw ValidationException::withMessages(['plan_id' => __('C\'est déjà votre formule.')]);
        }
        $periodEnd = $cabinet->period_ends_at->setTimezone(self::TZ)->startOfDay();
        $periodStart = $periodEnd->subMonths(self::months($cabinet->billing_cycle));
        $total = max(1, (int) $periodStart->diffInDays($periodEnd));
        $remaining = max(0, (int) $today->diffInDays($periodEnd));
        $currentPrice = (int) $currentPlan->priceFor($cabinet->billing_cycle);
        $higher = $plan->monthly_price_cents > $currentPlan->monthly_price_cents;
        $samePlanHigherCycle = $plan->monthly_price_cents === $currentPlan->monthly_price_cents && $cycle === 'yearly';

        // RG-COM-04: a lower plan, or going back to monthly, waits for the next renewal.
        if ((! $higher && ! $samePlanHigherCycle) || ($cycle === 'monthly' && $cabinet->billing_cycle === 'yearly')) {
            return [
                'kind' => 'scheduled', 'plan_id' => $plan->id, 'cycle' => $cycle,
                'effective_on' => $periodEnd->toDateString(),
                'amount_cents' => 0, 'discount_cents' => 0, 'tax_cents' => 0, 'total_cents' => 0,
            ];
        }

        if ($cycle === $cabinet->billing_cycle) {
            // Same cycle, higher plan: the difference for the days left, period unchanged.
            return $this->priced([
                'kind' => 'upgrade', 'plan_id' => $plan->id, 'cycle' => $cycle,
                'label' => __('Passage à la formule :plan (prorata)', ['plan' => $plan->name]),
                'period_start' => $today->toDateString(), 'period_end' => $periodEnd->subDay()->toDateString(),
                'amount_cents' => (int) round(($price - $currentPrice) * $remaining / $total),
            ]);
        }

        // Monthly to yearly: a new year starts today, the unused days of the month are credited.
        $credit = (int) round($currentPrice * $remaining / $total);

        return $this->priced([
            'kind' => 'switch', 'plan_id' => $plan->id, 'cycle' => $cycle,
            'label' => __('Abonnement :plan, :cycle', ['plan' => $plan->name, 'cycle' => $this->cycleLabel($cycle)]),
            'period_start' => $today->toDateString(), 'period_end' => $today->addYear()->subDay()->toDateString(),
            'amount_cents' => max(0, $price - $credit), 'credit_cents' => $credit,
        ]);
    }

    /** @param array<string,mixed> $q */
    private function priced(array $q, ?PromoCode $promo = null, int $periodMonths = 1): array
    {
        $discount = 0;
        if ($promo) {
            $covered = min($promo->months, $periodMonths);
            $discount = (int) round($q['amount_cents'] * $promo->percent_off / 100 * $covered / $periodMonths);
            $q['promo_code'] = $promo->code;
        }
        $net = $q['amount_cents'] - $discount;
        $tax = (int) round($net * (int) config('gesdoc.saas.vat_rate') / 100);

        return $q + ['discount_cents' => $discount, 'tax_cents' => $tax, 'total_cents' => $net + $tax];
    }

    public function cycleLabel(string $cycle): string
    {
        return $cycle === 'yearly' ? __('annuel') : __('mensuel');
    }

    /** SP-04: change plan or cycle. Returns the invoice to pay, or null when the change waits for renewal. */
    public function change(Cabinet $cabinet, Plan $plan, string $cycle, ?string $promoCode = null): ?SubscriptionInvoice
    {
        $promo = $this->hasPaidPeriod($cabinet) ? null : $this->findPromo($promoCode);
        $q = $this->quote($cabinet, $plan, $cycle, $promo);

        return DB::transaction(function () use ($cabinet, $plan, $cycle, $q, $promo) {
            // A cabinet without a paid period starts over: an unpaid renewal is replaced by the new invoice.
            $this->voidOpen($cabinet, $q['kind'] === 'new' ? ['new', 'upgrade', 'switch', 'renewal'] : ['new', 'upgrade', 'switch']);
            if ($q['kind'] === 'scheduled') {
                $cabinet->forceFill(['next_plan_id' => $plan->id, 'next_billing_cycle' => $cycle])->save();
                $this->voidOpen($cabinet, ['renewal']); // issued again with the new plan
                Audit::log('saas.plan_scheduled', $cabinet, ['plan' => $plan->code, 'cycle' => $cycle, 'on' => $q['effective_on']], $cabinet->id);

                return null;
            }
            if ($cabinet->next_plan_id) {
                $cabinet->forceFill(['next_plan_id' => null, 'next_billing_cycle' => null])->save();
            }
            $invoice = $this->issue($cabinet, $q, $promo);
            Audit::log('saas.plan_change', $cabinet, ['plan' => $plan->code, 'cycle' => $cycle, 'invoice' => $invoice->number], $cabinet->id);

            return $invoice;
        });
    }

    /** Voids unpaid invoices of these kinds, and gives back their promo use. */
    private function voidOpen(Cabinet $cabinet, array $kinds): void
    {
        SubscriptionInvoice::withoutGlobalScopes()->where('cabinet_id', $cabinet->id)->whereIn('status', ['due', 'pending'])->get()
            ->filter(fn (SubscriptionInvoice $i) => in_array($i->applies['kind'] ?? null, $kinds, true))
            ->each(function (SubscriptionInvoice $i) {
                $i->update(['status' => 'void']);
                if ($i->promo_code && ($i->applies['kind'] ?? null) === 'new') {
                    PromoCode::query()->where('code', $i->promo_code)->where('uses', '>', 0)->decrement('uses');
                }
            });
    }

    /** @param array<string,mixed> $q */
    public function issue(Cabinet $cabinet, array $q, ?PromoCode $promo = null): SubscriptionInvoice
    {
        $invoice = DB::transaction(function () use ($cabinet, $q, $promo) {
            $year = (int) CarbonImmutable::now(self::TZ)->format('Y');
            DB::table('platform_sequences')->insertOrIgnore(['key' => 'subscription_invoice', 'year' => $year, 'value' => 0]);
            $row = DB::table('platform_sequences')->where(['key' => 'subscription_invoice', 'year' => $year])->lockForUpdate()->first();
            DB::table('platform_sequences')->where('id', $row->id)->update(['value' => $row->value + 1]);

            if ($promo) {
                $promo->increment('uses');
            }

            return SubscriptionInvoice::create([
                'cabinet_id' => $cabinet->id,
                'plan_id' => $q['plan_id'],
                'number' => 'GD-'.$year.'-'.str_pad((string) ($row->value + 1), 6, '0', STR_PAD_LEFT),
                'label' => $q['label'],
                'period_start' => $q['period_start'],
                'period_end' => $q['period_end'],
                'amount_cents' => $q['amount_cents'],
                'discount_cents' => $q['discount_cents'],
                'tax_cents' => $q['tax_cents'],
                'total_cents' => $q['total_cents'],
                'promo_code' => $q['promo_code'] ?? null,
                'status' => $q['total_cents'] > 0 ? 'due' : 'paid',
                'paid_at' => $q['total_cents'] > 0 ? null : now(),
                'applies' => ['kind' => $q['kind'], 'plan_id' => $q['plan_id'], 'cycle' => $q['cycle'], 'period_end' => $q['period_end'],
                    'promo_id' => $promo?->id, 'promo_months' => $promo ? max(0, $promo->months - self::months($q['cycle'])) : null],
            ]);
        });
        if ($invoice->status === 'paid') {
            $this->apply($invoice); // fully discounted: nothing to pay
        }

        return $invoice;
    }

    /** SP-05: the payment is confirmed (by the gateway, or by GesDoc staff for a transfer). */
    public function markPaid(SubscriptionInvoice $invoice, string $method, ?string $reference = null): void
    {
        if ($invoice->status === 'paid') {
            return;
        }
        if ($invoice->status === 'void') {
            throw ValidationException::withMessages(['invoice' => __('Cette facture est annulée.')]);
        }
        DB::transaction(function () use ($invoice, $method, $reference) {
            $invoice->update(['status' => 'paid', 'paid_at' => now(), 'payment_method' => $method,
                'payment_reference' => $reference ?? $invoice->payment_reference]);
            $this->apply($invoice);
        });
    }

    private function apply(SubscriptionInvoice $invoice): void
    {
        $cabinet = Cabinet::query()->lockForUpdate()->findOrFail($invoice->cabinet_id);
        $a = $invoice->applies ?? [];
        $endsAt = CarbonImmutable::parse($a['period_end'], self::TZ)->addDay()->startOfDay()->utc();
        $before = $cabinet->status;
        $fill = ['plan_id' => $a['plan_id'], 'billing_cycle' => $a['cycle'], 'status' => 'active'];

        if (in_array($a['kind'], ['new', 'switch', 'renewal'], true)) {
            $fill['period_ends_at'] = $endsAt;
            $fill['next_plan_id'] = null;
            $fill['next_billing_cycle'] = null;
        }
        if ($a['kind'] === 'new') {
            $fill['cancelled_at'] = null;
            $fill['promo_code_id'] = $a['promo_id'] ?? null;
            $fill['promo_months_left'] = (int) ($a['promo_months'] ?? 0);
        }
        if ($a['kind'] === 'renewal' && ($a['promo_used'] ?? 0) > 0) {
            $fill['promo_months_left'] = max(0, $cabinet->promo_months_left - $a['promo_used']);
        }
        if ($before !== 'active') {
            $fill['status_changed_at'] = now();
        }
        $cabinet->forceFill($fill)->save();
        Audit::log('saas.invoice_paid', $invoice, ['number' => $invoice->number, 'method' => $invoice->payment_method, 'status_from' => $before], $cabinet->id);

        if ($a['kind'] !== 'renewal' || $cabinet->sms_allowance_on === null) {
            $this->grantAllowance($cabinet->refresh());
        }
    }

    /** RG-SP-02: cancelling keeps the paid period; a trial ends at once. */
    public function cancel(Cabinet $cabinet): void
    {
        DB::transaction(function () use ($cabinet) {
            $this->voidOpen($cabinet, ['new', 'upgrade', 'switch', 'renewal']);
            $fill = ['cancelled_at' => now(), 'next_plan_id' => null, 'next_billing_cycle' => null];
            if (! $this->hasPaidPeriod($cabinet)) {
                $fill += ['status' => 'cancelled', 'status_changed_at' => now()];
            }
            $cabinet->forceFill($fill)->save();
            Audit::log('saas.cancel', $cabinet, ['status' => $cabinet->status], $cabinet->id);
        });
    }

    public function resume(Cabinet $cabinet): void
    {
        if ($cabinet->cancelled_at && $this->hasPaidPeriod($cabinet)) {
            $cabinet->forceFill(['cancelled_at' => null])->save();
            Audit::log('saas.resume', $cabinet, [], $cabinet->id);
        }
    }

    /** SP-03: the platform staff suspends or reactivates an account. */
    public function suspend(Cabinet $cabinet, string $reason): void
    {
        $cabinet->forceFill(['status' => 'suspended', 'status_changed_at' => now()])->save();
        Audit::log('saas.suspend', $cabinet, ['reason' => $reason], $cabinet->id);
    }

    public function reactivate(Cabinet $cabinet): void
    {
        $status = match (true) {
            $cabinet->plan_id === null => 'active', // pilot cabinet
            $cabinet->trial_ends_at?->isFuture() && ! $this->hadPaidInvoice($cabinet) => 'trial',
            $cabinet->period_ends_at?->isFuture() => 'active',
            default => 'read_only',
        };
        $cabinet->forceFill(['status' => $status, 'status_changed_at' => now()])->save();
        Audit::log('saas.reactivate', $cabinet, ['status' => $status], $cabinet->id);
    }

    private function hadPaidInvoice(Cabinet $cabinet): bool
    {
        return SubscriptionInvoice::withoutGlobalScopes()->where('cabinet_id', $cabinet->id)->where('status', 'paid')->exists();
    }

    /** Monthly SMS included in the plan (chapter 8.1), once per calendar month. */
    public function grantAllowance(Cabinet $cabinet): int
    {
        $sms = $cabinet->plan_id ? (int) $cabinet->plan?->sms_per_month : 0;
        $month = CarbonImmutable::now(self::TZ)->startOfMonth();
        if ($sms <= 0 || $cabinet->status !== 'active' || ($cabinet->sms_allowance_on && $cabinet->sms_allowance_on->gte($month))) {
            return 0;
        }
        $this->current->runAs($cabinet, fn () => app(ReminderService::class)->addCredits($sms, __('SMS inclus dans la formule :plan', ['plan' => $cabinet->plan->name])));
        $cabinet->forceFill(['sms_allowance_on' => $month->toDateString()])->save();

        return $sms;
    }

    /**
     * The daily run (RG-SP-01, RG-SP-02, RG-COM-04). Nothing is ever deleted here:
     * a closed account waits for a person to delete it, once the legal retention is confirmed.
     *
     * @return array<string,int>
     */
    public function runLifecycle(): array
    {
        $now = now();
        $count = ['read_only' => 0, 'suspended' => 0, 'cancelled' => 0, 'closed' => 0, 'renewals' => 0, 'sms' => 0];
        $move = function (Cabinet $c, string $status, string $why) use (&$count) {
            $from = $c->status;
            $c->forceFill(['status' => $status, 'status_changed_at' => now()])->save();
            Audit::log('saas.status', $c, ['from' => $from, 'to' => $status, 'why' => $why], $c->id);
            $count[$status]++;
        };

        Cabinet::query()->whereNotNull('plan_id')->where('status', 'trial')->where('trial_ends_at', '<=', $now)
            ->each(fn (Cabinet $c) => $move($c, 'read_only', 'trial_over'));

        Cabinet::query()->whereNotNull('plan_id')->where('status', 'active')->whereNotNull('cancelled_at')->where('period_ends_at', '<=', $now)
            ->each(fn (Cabinet $c) => $move($c, 'cancelled', 'cancelled'));

        Cabinet::query()->whereNotNull('plan_id')->where('status', 'active')->whereNull('cancelled_at')
            ->where('period_ends_at', '<=', $now->subDays((int) config('gesdoc.saas.grace_days')))
            ->each(fn (Cabinet $c) => $move($c, 'read_only', 'unpaid'));

        Cabinet::query()->where('status', 'read_only')->where('status_changed_at', '<=', $now->subDays((int) config('gesdoc.saas.read_only_days')))
            ->each(fn (Cabinet $c) => $move($c, 'suspended', 'read_only_over'));

        Cabinet::query()->where('status', 'cancelled')->where('status_changed_at', '<=', $now->subDays((int) config('gesdoc.saas.export_days')))
            ->each(fn (Cabinet $c) => $move($c, 'closed', 'export_period_over'));

        Cabinet::query()->with(['plan', 'nextPlan'])->whereNotNull('plan_id')->where('status', 'active')->whereNull('cancelled_at')
            ->where('period_ends_at', '<=', $now->addDays((int) config('gesdoc.saas.renewal_notice_days')))
            ->each(function (Cabinet $c) use (&$count) {
                if ($this->issueRenewal($c)) {
                    $count['renewals']++;
                }
            });

        Cabinet::query()->with('plan')->whereNotNull('plan_id')->where('status', 'active')
            ->each(function (Cabinet $c) use (&$count) {
                $count['sms'] += $this->grantAllowance($c) > 0 ? 1 : 0;
            });

        return $count;
    }

    /** RG-COM-04: the renewal uses the plan chosen for the next period. */
    public function issueRenewal(Cabinet $cabinet): ?SubscriptionInvoice
    {
        $plan = $cabinet->nextPlan ?? $cabinet->plan;
        $cycle = $cabinet->next_billing_cycle ?? $cabinet->billing_cycle;
        if (! $plan || $plan->monthly_price_cents === null) {
            return null; // on quote: billed by hand from the console
        }
        $start = $cabinet->period_ends_at->setTimezone(self::TZ)->startOfDay();
        $exists = SubscriptionInvoice::withoutGlobalScopes()->where('cabinet_id', $cabinet->id)
            ->whereDate('period_start', $start->toDateString())->where('status', '!=', 'void')->exists();
        if ($exists) {
            return null;
        }
        $months = self::months($cycle);
        $promo = $cabinet->promo_months_left > 0 && $cabinet->promo_code_id ? PromoCode::query()->find($cabinet->promo_code_id) : null;
        $q = $this->priced([
            'kind' => 'renewal', 'plan_id' => $plan->id, 'cycle' => $cycle,
            'label' => __('Renouvellement :plan, :cycle', ['plan' => $plan->name, 'cycle' => $this->cycleLabel($cycle)]),
            'period_start' => $start->toDateString(), 'period_end' => $start->addMonths($months)->subDay()->toDateString(),
            'amount_cents' => $plan->priceFor($cycle),
        ], $promo ? $promo->replicate()->forceFill(['months' => min($cabinet->promo_months_left, $months)]) : null, $months);

        $invoice = $this->issue($cabinet, $q);
        if ($promo) {
            $invoice->update(['applies' => $invoice->applies + ['promo_used' => min($cabinet->promo_months_left, $months)]]);
        }

        return $invoice;
    }

    /** SP-07: monthly recurring revenue (before tax) and account counts. */
    public function indicators(): array
    {
        $cabinets = Cabinet::query()->with('plan')->get();
        $paying = $cabinets->filter(fn (Cabinet $c) => $c->status === 'active' && $c->plan?->monthly_price_cents !== null && $c->cancelled_at === null);
        $mrr = $paying->sum(fn (Cabinet $c) => $c->billing_cycle === 'yearly'
            ? (int) round($c->plan->priceFor('yearly') / 12) : (int) $c->plan->monthly_price_cents);
        $monthStart = CarbonImmutable::now(self::TZ)->startOfMonth()->utc();

        return [
            'mrr_cents' => $mrr,
            'paying' => $paying->count(),
            'by_status' => $cabinets->countBy('status')->all(),
            'by_plan' => $paying->countBy(fn (Cabinet $c) => $c->plan->name)->all(),
            'cancellations_month' => $cabinets->filter(fn (Cabinet $c) => $c->cancelled_at && $c->cancelled_at->gte($monthStart))->count(),
            'signups_month' => $cabinets->filter(fn (Cabinet $c) => $c->created_at->gte($monthStart))->count(),
            'collected_month_cents' => (int) SubscriptionInvoice::withoutGlobalScopes()->where('status', 'paid')->where('paid_at', '>=', $monthStart)->sum('total_cents'),
            'awaiting_transfer' => SubscriptionInvoice::withoutGlobalScopes()->where('status', 'pending')->count(),
        ];
    }
}
