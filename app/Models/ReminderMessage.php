<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** RA-04: one reminder sent (or tried) to a patient. */
class ReminderMessage extends Model
{
    use BelongsToCabinet;

    public const KINDS = ['day_before', 'two_hours', 'follow_up'];

    public const CHANNELS = ['sms', 'whatsapp', 'email'];

    public const STATUSES = ['queued', 'sent', 'delivered', 'failed'];

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['sent_at' => 'datetime', 'delivered_at' => 'datetime'];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class);
    }
}
