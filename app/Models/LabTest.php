<?php

namespace App\Models;

use App\Support\CurrentCabinet;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use InvalidArgumentException;

/** RG-DO-03: a lab test of the shared catalog (cabinet_id null) or of one cabinet. */
class LabTest extends Model
{
    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['alt_units' => 'array', 'ranges' => 'array', 'key' => 'boolean', 'active' => 'boolean'];
    }

    protected static function booted(): void
    {
        static::addGlobalScope('cabinet', function (Builder $builder) {
            $builder->where(fn ($q) => $q->whereNull('lab_tests.cabinet_id')
                ->orWhere('lab_tests.cabinet_id', app(CurrentCabinet::class)->id()));
        });
    }

    /** @return list<string> */
    public function units(): array
    {
        return [$this->unit, ...collect($this->alt_units ?? [])->pluck('unit')->all()];
    }

    /** Value converted to the reference unit, for the curves. */
    public function toReference(float $value, string $unit): float
    {
        if ($unit === $this->unit) {
            return $value;
        }
        $alt = collect($this->alt_units ?? [])->firstWhere('unit', $unit) ?? throw new InvalidArgumentException("Unité inconnue : {$unit}");

        return round($value * (float) $alt['factor'], 4);
    }

    /** Normal values for this sex and age, most specific first. @return array{low: ?float, high: ?float}|null */
    public function rangeFor(?string $sex, ?int $age): ?array
    {
        $match = collect($this->ranges ?? [])
            ->filter(fn ($r) => (($r['sex'] ?? null) === null || $r['sex'] === $sex)
                && ($age === null || ((($r['min_age'] ?? null) === null || $age >= $r['min_age']) && (($r['max_age'] ?? null) === null || $age <= $r['max_age']))))
            ->sortByDesc(fn ($r) => (($r['sex'] ?? null) !== null ? 2 : 0) + ((($r['min_age'] ?? null) !== null || ($r['max_age'] ?? null) !== null) ? 1 : 0))
            ->first();

        return $match ? ['low' => isset($match['low']) ? (float) $match['low'] : null, 'high' => isset($match['high']) ? (float) $match['high'] : null] : null;
    }
}
