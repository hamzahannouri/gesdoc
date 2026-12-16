<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockMovement extends Model
{
    use BelongsToCabinet;

    public const UPDATED_AT = null;

    public const KINDS = ['in' => 'Entrée', 'out' => 'Sortie', 'adjust' => 'Inventaire', 'discard' => 'Mise au rebut'];

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['quantity' => 'integer'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function lot(): BelongsTo
    {
        return $this->belongsTo(StockLot::class, 'stock_lot_id');
    }
}
