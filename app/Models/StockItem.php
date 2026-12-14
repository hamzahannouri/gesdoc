<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** SK-01: a product followed in stock (consumable, vaccine, medicine). */
class StockItem extends Model
{
    use BelongsToCabinet;

    public const CATEGORIES = [
        'consommable' => 'Consommable',
        'vaccin' => 'Vaccin',
        'medicament' => 'Médicament',
        'autre' => 'Autre',
    ];

    protected $guarded = ['id', 'cabinet_id', 'quantity'];

    protected function casts(): array
    {
        return ['active' => 'boolean', 'alert_threshold' => 'integer', 'quantity' => 'integer'];
    }

    public function lots(): HasMany
    {
        return $this->hasMany(StockLot::class);
    }

    public function movements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    public function isLow(): bool
    {
        return $this->active && $this->alert_threshold > 0 && $this->quantity <= $this->alert_threshold;
    }
}
