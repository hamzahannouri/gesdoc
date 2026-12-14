<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Global reference list (RG-OR-03), shared by all cabinets. */
class Medication extends Model
{
    protected $guarded = ['id'];

    protected $appends = ['display'];

    protected $casts = ['ppv_cents' => 'integer', 'reimbursement_rate' => 'integer', 'is_generic' => 'boolean'];

    public function getDisplayAttribute(): string
    {
        return trim($this->name.' '.($this->dosage ?? '').' '.($this->form ? '· '.$this->form : ''));
    }
}
