<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Note d'honoraires (FA-03). Never deleted: cancelled by a credit note (RG-FA-01). */
class Invoice extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['issued_at' => 'datetime', 'claim_sent_on' => 'date:Y-m-d', 'organism_paid_on' => 'date:Y-m-d'];
    }

    protected static function booted(): void
    {
        static::deleting(fn () => throw new \LogicException('Une note d\'honoraires ne se supprime pas : utilisez un avoir.'));
    }

    /** @return HasMany<InvoiceLine, $this> */
    public function lines(): HasMany
    {
        return $this->hasMany(InvoiceLine::class);
    }

    /** @return HasMany<Payment, $this> */
    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class)->orderBy('paid_at');
    }

    /** @return HasMany<CreditNote, $this> */
    public function creditNotes(): HasMany
    {
        return $this->hasMany(CreditNote::class);
    }

    public function creditedCents(): int
    {
        return (int) $this->creditNotes()->sum('amount_cents');
    }

    /** @return BelongsTo<Patient, $this> */
    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    public function organism(): BelongsTo
    {
        return $this->belongsTo(InsuranceOrganism::class, 'insurance_organism_id');
    }

    /** @return BelongsTo<User, $this> */
    public function doctor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'doctor_id');
    }

    public function paidCents(): int
    {
        return (int) $this->payments()->sum('amount_cents');
    }

    public function dueCents(): int
    {
        if ($this->status === 'cancelled') {
            return 0;
        }

        return max(0, $this->total_cents - $this->organism_share_cents - $this->creditedCents() - $this->paidCents());
    }

    public function refreshStatus(): void
    {
        if ($this->status === 'cancelled') {
            return;
        }
        $paid = $this->paidCents();
        $due = $this->total_cents - $this->organism_share_cents - $this->creditedCents();
        $this->update(['status' => $paid <= 0 ? ($due <= 0 ? 'paid' : 'unpaid') : ($paid >= $due ? 'paid' : 'partial')]);
    }
}
