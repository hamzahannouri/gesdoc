<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Prescription extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    public const TYPES = ['medicaments', 'biologie', 'imagerie'];

    protected function casts(): array
    {
        return ['issued_at' => 'datetime'];
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PrescriptionLine::class)->orderBy('position');
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'doctor_id');
    }

    public function consultation(): BelongsTo
    {
        return $this->belongsTo(Consultation::class);
    }

    public function replaces(): BelongsTo
    {
        return $this->belongsTo(self::class, 'replaces_id');
    }

    public function replacedBy(): HasOne
    {
        return $this->hasOne(self::class, 'replaces_id');
    }

    /** RG-OR-02: once issued (printed) a prescription can no longer change. */
    public function isLocked(): bool
    {
        return $this->status !== 'draft';
    }
}
