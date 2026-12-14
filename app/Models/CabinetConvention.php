<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** AM-03: agreement between the cabinet and an organism for tiers payant. */
class CabinetConvention extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['active' => 'boolean', 'rate' => 'integer'];
    }

    public function organism(): BelongsTo
    {
        return $this->belongsTo(InsuranceOrganism::class, 'insurance_organism_id');
    }

    public static function activeFor(?int $organismId): ?self
    {
        return $organismId ? self::query()->where('insurance_organism_id', $organismId)->where('active', true)->first() : null;
    }
}
