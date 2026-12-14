<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Chapter 8.1: a GesDoc offer. Null quotas mean "unlimited" (or "on quote" for the price). */
class Plan extends Model
{
    public const FEATURES = ['sms_reminders', 'amo', 'advanced_stats'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['features' => 'array', 'public' => 'boolean', 'active' => 'boolean'];
    }

    public function hasFeature(string $feature): bool
    {
        return in_array($feature, $this->features ?? [], true);
    }

    /** RG-COM-02: a year is billed 10 months. */
    public function priceFor(string $cycle): ?int
    {
        if ($this->monthly_price_cents === null) {
            return null;
        }

        return $cycle === 'yearly' ? $this->monthly_price_cents * 10 : $this->monthly_price_cents;
    }

    /** @return array<string,mixed> */
    public function toOffer(): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'monthly_price_cents' => $this->monthly_price_cents,
            'yearly_price_cents' => $this->priceFor('yearly'),
            'max_doctors' => $this->max_doctors,
            'max_users' => $this->max_users,
            'sms_per_month' => $this->sms_per_month,
            'storage_mb' => $this->storage_mb,
            'features' => $this->features ?? [],
            'public' => $this->public,
            'active' => $this->active,
            'position' => $this->position,
        ];
    }
}
