<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MedicalHistory extends Model
{
    use BelongsToCabinet;

    protected $table = 'medical_history';

    protected $guarded = ['id', 'cabinet_id'];

    public const TYPES = ['medical', 'surgical', 'family', 'allergy', 'treatment', 'vaccination', 'risk'];

    protected function casts(): array
    {
        // EX-SEC-02: application-level encryption of the most sensitive fields.
        return ['label' => 'encrypted', 'note' => 'encrypted', 'date' => 'date', 'active' => 'boolean'];
    }

    /** @return BelongsTo<Patient, $this> */
    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }
}
