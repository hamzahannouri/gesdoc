<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Subscription of a cabinet. What the cabinet may do follows accessLevel():
 *  - full:      paid (or trial) period running;
 *  - grace:     period ended, a few days of full access left (unpaid banner);
 *  - read_only: unpaid after the grace days, or cancelled. Data stays readable and exportable;
 *  - suspended: blocked by the platform admin. Only the export and sign-out stay open.
 *
 * @property int $id
 * @property int $cabinet_id
 * @property int $plan_id
 * @property string $billing_cycle
 * @property string $status
 * @property CarbonImmutable $started_on
 * @property CarbonImmutable $current_period_end
 * @property int|null $grace_days
 * @property string|null $notes
 * @property-read Plan $plan
 * @property-read Cabinet $cabinet
 * @property-read Collection<int, SubscriptionPayment> $payments
 */
class Subscription extends Model
{
    public const STATUSES = ['trial', 'active', 'suspended', 'cancelled'];

    public const CYCLES = ['monthly', 'yearly'];

    public const METHODS = ['virement', 'especes', 'cheque', 'carte'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['started_on' => 'immutable_date', 'current_period_end' => 'immutable_date'];
    }

    /** @return BelongsTo<Cabinet, $this> */
    public function cabinet(): BelongsTo
    {
        return $this->belongsTo(Cabinet::class);
    }

    /** @return BelongsTo<Plan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    /** @return HasMany<SubscriptionPayment, $this> */
    public function payments(): HasMany
    {
        return $this->hasMany(SubscriptionPayment::class)->orderByDesc('paid_on');
    }

    public function graceDays(): int
    {
        return $this->grace_days ?? (int) config('saas.grace_days');
    }

    public function graceEndsOn(): CarbonImmutable
    {
        return $this->current_period_end->addDays($this->graceDays());
    }

    public function accessLevel(?CarbonImmutable $today = null): string
    {
        $today ??= CarbonImmutable::today();

        return match (true) {
            $this->status === 'suspended' => 'suspended',
            $this->status === 'cancelled' => 'read_only',
            $today->lte($this->current_period_end) => 'full',
            $today->lte($this->graceEndsOn()) => 'grace',
            default => 'read_only',
        };
    }

    /** Paid status shown to the platform admin. */
    public function paymentState(): string
    {
        return match ($this->accessLevel()) {
            'full' => $this->status === 'trial' ? 'trial' : 'paid',
            'grace', 'read_only' => $this->status === 'cancelled' ? 'cancelled' : 'unpaid',
            default => 'suspended',
        };
    }

    /** End of the period that starts the day after $from. */
    public function periodEndFrom(CarbonImmutable $from): CarbonImmutable
    {
        return ($this->billing_cycle === 'yearly' ? $from->addYear() : $from->addMonth())->subDay();
    }
}
