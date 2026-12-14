<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** RA-05: "come back for your check-up" reminder planned by a doctor. */
class FollowUpReminder extends Model
{
    use BelongsToCabinet;

    public const STATUSES = ['pending', 'sent', 'booked', 'cancelled'];

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['due_on' => 'date', 'sent_at' => 'datetime'];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'doctor_id');
    }
}
