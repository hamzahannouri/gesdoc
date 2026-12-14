<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** SP-06: a discount on the first months of a subscription. */
class PromoCode extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['expires_on' => 'date', 'active' => 'boolean'];
    }

    public function usable(): bool
    {
        return $this->active
            && ($this->max_uses === null || $this->uses < $this->max_uses)
            && ($this->expires_on === null || $this->expires_on->endOfDay()->isFuture());
    }
}
