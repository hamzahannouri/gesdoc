<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $id
 * @property string $code
 * @property string $name
 * @property int $price_monthly_cents
 * @property int $price_yearly_cents
 * @property int|null $max_users
 * @property int|null $storage_limit_mb
 * @property list<string>|null $modules
 * @property bool $is_active
 * @property int $position
 * @property int|null $subscriptions_count
 */
class Plan extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['modules' => 'array', 'is_active' => 'boolean'];
    }

    /** @return HasMany<Subscription, $this> */
    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function priceFor(string $cycle): int
    {
        return $cycle === 'yearly' ? $this->price_yearly_cents : $this->price_monthly_cents;
    }
}
