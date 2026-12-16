<?php

namespace App\Models\Concerns;

use App\Models\Cabinet;
use App\Support\CurrentCabinet;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use RuntimeException;

/**
 * RG-SP-03: every query on a tenant table is filtered by the current cabinet.
 * Outside a cabinet context (console) no filter applies, and inserts must set cabinet_id.
 */
trait BelongsToCabinet
{
    public static function bootBelongsToCabinet(): void
    {
        static::addGlobalScope('cabinet', function (Builder $builder) {
            $id = app(CurrentCabinet::class)->id();
            if ($id !== null) {
                $builder->where($builder->getModel()->getTable().'.cabinet_id', $id);
            }
        });

        static::creating(function ($model) {
            $id = app(CurrentCabinet::class)->id();
            if ($model->cabinet_id === null) {
                $model->cabinet_id = $id ?? throw new RuntimeException('No current cabinet for '.static::class);
            } elseif ($id !== null && (int) $model->cabinet_id !== $id) {
                throw new RuntimeException('Cross-cabinet write refused for '.static::class);
            }
        });
    }

    /** @return BelongsTo<Cabinet, $this> */
    public function cabinet(): BelongsTo
    {
        return $this->belongsTo(Cabinet::class);
    }
}
