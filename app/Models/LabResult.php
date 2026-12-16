<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** DO-05: one lab value, with who entered it, when, and its source document (RG-DO-04). */
class LabResult extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['sampled_on' => 'date', 'value' => 'float', 'value_ref' => 'float', 'history' => 'array'];
    }

    public function test(): BelongsTo
    {
        return $this->belongsTo(LabTest::class, 'lab_test_id');
    }

    public function file(): BelongsTo
    {
        return $this->belongsTo(PatientFile::class, 'patient_file_id');
    }

    public function enteredBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'entered_by');
    }
}
