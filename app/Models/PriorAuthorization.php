<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** AM-04: demande d'accord préalable. */
class PriorAuthorization extends Model
{
    use BelongsToCabinet;

    public const STATUSES = ['pending', 'approved', 'rejected', 'cancelled'];

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['requested_on' => 'date', 'decided_on' => 'date', 'last_follow_up_on' => 'date'];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    public function organism(): BelongsTo
    {
        return $this->belongsTo(InsuranceOrganism::class, 'insurance_organism_id');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'doctor_id');
    }

    /** Pending and without news for $days days. */
    public function needsFollowUp(int $days, \DateTimeInterface $today): bool
    {
        if ($this->status !== 'pending') {
            return false;
        }
        $last = $this->last_follow_up_on ?? $this->requested_on;

        return $last->diffInDays($today) >= $days;
    }
}
