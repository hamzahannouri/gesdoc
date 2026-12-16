<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PrescriptionLine extends Model
{
    public $timestamps = false;

    protected $guarded = ['id'];

    public function medication(): BelongsTo
    {
        return $this->belongsTo(Medication::class);
    }

    public function posology(): string
    {
        return collect([$this->dose, $this->frequency, $this->moment, $this->duration ? 'pendant '.$this->duration : null, $this->route ? 'voie '.$this->route : null])
            ->filter()->implode(', ');
    }
}
