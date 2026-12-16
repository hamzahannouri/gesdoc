<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Appointment extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    /** RG-AG-02: allowed status transitions. */
    public const TRANSITIONS = [
        'planned' => ['confirmed', 'arrived', 'cancelled', 'no_show'],
        'confirmed' => ['planned', 'arrived', 'cancelled', 'no_show'],
        'arrived' => ['in_consultation', 'cancelled', 'confirmed'],
        'in_consultation' => ['done', 'arrived'],
        'done' => [],
        'cancelled' => ['planned'],
        'no_show' => ['planned'],
    ];

    public const ACTIVE_STATUSES = ['planned', 'confirmed', 'arrived', 'in_consultation', 'done'];

    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'arrived_at' => 'datetime',
            'called_at' => 'datetime',
            'left_at' => 'datetime',
            'moved_at' => 'datetime',
            'patient_answered_at' => 'datetime',
            'forced_overbooking' => 'boolean',
            'is_urgent' => 'boolean',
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

    /** @return BelongsTo<AppointmentType, $this> */
    public function type(): BelongsTo
    {
        return $this->belongsTo(AppointmentType::class, 'appointment_type_id');
    }

    /** @return HasMany<AppointmentStatusChange, $this> */
    public function statusChanges(): HasMany
    {
        return $this->hasMany(AppointmentStatusChange::class)->orderBy('created_at');
    }

    /** @return HasOne<Consultation, $this> */
    public function consultation(): HasOne
    {
        return $this->hasOne(Consultation::class);
    }

    public function canTransitionTo(string $status): bool
    {
        return in_array($status, self::TRANSITIONS[$this->status] ?? [], true);
    }

    /** Changes the status, timestamped with its author (RG-AG-02). */
    public function transitionTo(string $status, array $extra = []): void
    {
        if (! $this->canTransitionTo($status)) {
            throw ValidationException::withMessages([
                'status' => __('Changement de statut impossible : :from → :to', ['from' => __('status.'.$this->status), 'to' => __('status.'.$status)]),
            ]);
        }

        DB::transaction(function () use ($status, $extra) {
            $from = $this->status;
            $attributes = ['status' => $status, ...$extra];
            if ($status === 'arrived' && ! $this->arrived_at) {
                $attributes['arrived_at'] = now();
            }
            if ($status === 'in_consultation') {
                $attributes['called_at'] = now();
            }
            $this->update($attributes);
            AppointmentStatusChange::create([
                'cabinet_id' => $this->cabinet_id,
                'appointment_id' => $this->id,
                'from_status' => $from,
                'to_status' => $status,
                'user_id' => Auth::id(),
                'created_at' => now(),
            ]);
        });
    }

    /** Overlapping active appointments for the same doctor (RG-AG-01). */
    public static function overlapping(int $doctorId, $start, $end, ?int $ignoreId = null): Builder
    {
        return self::query()
            ->where('doctor_id', $doctorId)
            ->whereIn('status', ['planned', 'confirmed', 'arrived', 'in_consultation'])
            ->where('starts_at', '<', $end)
            ->where('ends_at', '>', $start)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId));
    }

    /**
     * Waiting-room state (E-04): waiting, in_consultation, to_pay, left.
     */
    public function queueState(): ?string
    {
        return match (true) {
            $this->status === 'arrived' => 'waiting',
            $this->status === 'in_consultation' => 'in_consultation',
            $this->status === 'done' && $this->left_at === null => 'to_pay',
            $this->status === 'done' => 'left',
            default => null,
        };
    }
}
