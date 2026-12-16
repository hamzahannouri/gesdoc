<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Consultation extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    public const VITALS = ['bp_systolic', 'bp_diastolic', 'pulse', 'temperature', 'weight', 'height', 'spo2', 'glycemia'];

    public const TEXT_FIELDS = ['reason', 'anamnesis', 'examination', 'diagnosis', 'plan'];

    protected function casts(): array
    {
        return [
            // EX-SEC-02: clinical notes are encrypted by the application.
            'reason' => 'encrypted',
            'anamnesis' => 'encrypted',
            'examination' => 'encrypted',
            'diagnosis' => 'encrypted',
            'plan' => 'encrypted',
            'icd10_codes' => 'array',
            'started_at' => 'datetime',
            'closed_at' => 'datetime',
            'free_of_charge_alert' => 'boolean',
            'temperature' => 'float',
            'weight' => 'float',
            'height' => 'float',
            'bmi' => 'float',
            'glycemia' => 'float',
        ];
    }

    /** @return BelongsTo<Patient, $this> */
    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    /** @return BelongsTo<User, $this> */
    public function doctor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'doctor_id');
    }

    /** @return BelongsTo<Appointment, $this> */
    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class);
    }

    /** @return HasMany<PerformedAct, $this> */
    public function acts(): HasMany
    {
        return $this->hasMany(PerformedAct::class);
    }

    /** @return HasMany<Prescription, $this> */
    public function prescriptions(): HasMany
    {
        return $this->hasMany(Prescription::class);
    }

    /** @return HasMany<MedicalDocument, $this> */
    public function documents(): HasMany
    {
        return $this->hasMany(MedicalDocument::class);
    }

    /** @return HasMany<ConsultationAddendum, $this> */
    public function addenda(): HasMany
    {
        return $this->hasMany(ConsultationAddendum::class)->orderBy('created_at');
    }

    /** RG-CO-01: BMI from weight (kg) and height (cm). */
    public static function computeBmi(?float $weight, ?float $height): ?float
    {
        if (! $weight || ! $height) {
            return null;
        }
        $m = $height / 100;

        return round($weight / ($m * $m), 2);
    }

    /** RG-CO-02: editable while open, and 24 h after closing. */
    public function isEditable(): bool
    {
        if ($this->status === 'open') {
            return true;
        }
        $hours = (int) ($this->cabinet?->setting('consultation_edit_hours') ?? 24);

        return $this->closed_at !== null && $this->closed_at->copy()->addHours($hours)->isFuture();
    }
}
