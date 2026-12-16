<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

class Patient extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id', 'file_number'];

    protected $appends = ['full_name', 'age'];

    protected function casts(): array
    {
        return [
            'birth_date' => 'date',
            'consent_data_at' => 'datetime',
            'consent_reminders_at' => 'datetime',
            'archived_at' => 'datetime',
        ];
    }

    public function getFullNameAttribute(): string
    {
        return mb_strtoupper($this->last_name).' '.$this->first_name;
    }

    public function getAgeAttribute(): ?int
    {
        return $this->birth_date?->age;
    }

    public function isMinor(): bool
    {
        return $this->birth_date !== null && $this->birth_date->age < 18;
    }

    /** @return HasMany<MedicalHistory, $this> */
    public function history(): HasMany
    {
        return $this->hasMany(MedicalHistory::class);
    }

    /** @return HasMany<Appointment, $this> */
    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class);
    }

    /** @return HasMany<Consultation, $this> */
    public function consultations(): HasMany
    {
        return $this->hasMany(Consultation::class);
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

    public function files(): HasMany
    {
        return $this->hasMany(PatientFile::class);
    }

    public function labResults(): HasMany
    {
        return $this->hasMany(LabResult::class);
    }

    public function organism(): BelongsTo
    {
        return $this->belongsTo(InsuranceOrganism::class, 'insurance_organism_id');
    }

    /** @return HasMany<Invoice, $this> */
    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    public function scopeActive(Builder $q): Builder
    {
        return $q->whereNull('archived_at');
    }

    /** Search by name (latin or arabic), phone, CIN or file number (P-03). */
    public function scopeSearch(Builder $q, ?string $term): Builder
    {
        $term = trim((string) $term);
        if ($term === '') {
            return $q;
        }

        $digits = preg_replace('/\D+/', '', $term);

        return $q->where(function (Builder $w) use ($term, $digits) {
            $like = '%'.mb_strtolower($term).'%';
            if (DB::getDriverName() === 'pgsql') {
                $w->whereRaw("unaccent(lower(last_name || ' ' || first_name)) like unaccent(?)", [$like])
                    ->orWhereRaw("unaccent(lower(first_name || ' ' || last_name)) like unaccent(?)", [$like]);
            } else {
                $w->whereRaw('lower('.\App\Support\Sql::concatWithSpace('last_name', 'first_name').') like ?', [$like])
                    ->orWhereRaw('lower('.\App\Support\Sql::concatWithSpace('first_name', 'last_name').') like ?', [$like]);
            }
            $w->orWhere('last_name_ar', 'like', "%{$term}%")
                ->orWhere('first_name_ar', 'like', "%{$term}%")
                ->orWhere('cin', \App\Support\Sql::ilike(), $term.'%')
                ->orWhere('file_number', 'like', "%{$term}%");
            if (strlen((string) $digits) >= 4) {
                $w->orWhere('phone', 'like', '%'.ltrim((string) $digits, '0').'%');
            }
        });
    }

    /** RG-DP-05: phone numbers are stored in +212 format. */
    public static function normalizePhone(?string $phone): ?string
    {
        if ($phone === null || trim($phone) === '') {
            return null;
        }
        $digits = preg_replace('/\D+/', '', $phone);
        if (str_starts_with($phone, '+')) {
            return '+'.$digits;
        }
        if (str_starts_with($digits, '00')) {
            return '+'.substr($digits, 2);
        }
        if (str_starts_with($digits, '212')) {
            return '+'.$digits;
        }
        if (str_starts_with($digits, '0')) {
            return '+212'.substr($digits, 1);
        }

        return '+212'.$digits;
    }

    /** RG-AG-04: number of no-shows over the configured window. */
    public function noShowCount(int $months = 12): int
    {
        return $this->appointments()->where('status', 'no_show')
            ->where('starts_at', '>=', now()->subMonths($months))->count();
    }

    /** Amount still due on issued invoices. */
    public function balanceCents(): int
    {
        return (int) $this->invoices()->whereIn('status', ['unpaid', 'partial'])->get()
            ->sum(fn (Invoice $i) => $i->dueCents());
    }
}
