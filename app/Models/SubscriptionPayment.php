<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $subscription_id
 * @property int $cabinet_id
 * @property int $amount_cents
 * @property CarbonImmutable $paid_on
 * @property string $method
 * @property string|null $reference
 * @property CarbonImmutable $period_start
 * @property CarbonImmutable $period_end
 * @property int|null $recorded_by
 * @property-read User|null $recorder
 */
class SubscriptionPayment extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['paid_on' => 'immutable_date', 'period_start' => 'immutable_date', 'period_end' => 'immutable_date'];
    }

    /** @return BelongsTo<Subscription, $this> */
    public function subscription(): BelongsTo
    {
        return $this->belongsTo(Subscription::class);
    }

    /** @return BelongsTo<User, $this> */
    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
