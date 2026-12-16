<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/** RG-AM-01: platform-wide list of AMO bodies, mutuelles and insurers. */
class InsuranceOrganism extends Model
{
    public const KINDS = ['amo', 'mutuelle', 'assurance'];

    /** Patient coverage_type kept for older screens and exports. */
    public const COVERAGE_TYPES = ['CNSS' => 'amo_cnss', 'CNOPS' => 'cnops'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['active' => 'boolean', 'default_rate' => 'integer'];
    }

    public function scopeActive(Builder $q): Builder
    {
        return $q->where('active', true);
    }

    public function coverageType(): string
    {
        return self::COVERAGE_TYPES[$this->code] ?? ($this->kind === 'amo' ? 'amo_cnss' : $this->kind);
    }

    public static function options(): array
    {
        return self::query()->active()->orderByRaw("case kind when 'amo' then 0 when 'mutuelle' then 1 else 2 end")->orderBy('name')
            ->get(['id', 'code', 'name', 'name_ar', 'kind', 'default_rate'])->toArray();
    }
}
