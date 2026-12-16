<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PerformedAct extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return [
            'details' => 'array',
            'next_booster_on' => 'date',
            'cancelled_at' => 'datetime',
            'performed_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Patient, $this> */
    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    /** @return BelongsTo<Consultation, $this> */
    public function consultation(): BelongsTo
    {
        return $this->belongsTo(Consultation::class);
    }

    public function act(): BelongsTo
    {
        return $this->belongsTo(Act::class);
    }

    /** @return BelongsTo<User, $this> */
    public function doctor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'doctor_id');
    }

    public function totalCents(): int
    {
        return $this->unit_price_cents * $this->quantity;
    }

    /** Acts waiting to be billed at reception (FA-01). */
    public function scopeUnbilled(Builder $q): Builder
    {
        return $q->whereNull('invoice_id')->whereNull('cancelled_at');
    }
}
