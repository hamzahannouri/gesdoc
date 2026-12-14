<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Arr;

class Cabinet extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'settings' => 'array',
            'trial_ends_at' => 'datetime',
            'period_ends_at' => 'datetime',
            'status_changed_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'onboarded_at' => 'datetime',
            'sms_allowance_on' => 'date',
        ];
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function nextPlan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'next_plan_id');
    }

    /**
     * Chapter 8.1: what the plan includes. A cabinet with no plan (the pilot, or one set up
     * before lot 2) keeps every module and no quota, as agreed in writing (RG-COM-06).
     */
    public function hasFeature(string $feature): bool
    {
        return $this->plan_id === null || (bool) $this->plan?->hasFeature($feature);
    }

    /** Quota of the plan: max_doctors, max_users, storage_mb, sms_per_month. Null means no limit. */
    public function limit(string $key): ?int
    {
        if ($this->plan_id === null) {
            return $key === 'storage_mb' ? (int) $this->setting('storage_quota_mb') : null;
        }
        $value = $this->plan?->{$key};

        return $value === null ? null : (int) $value;
    }

    /** RG-SP-01: read-only after the trial, suspended 30 days later. */
    public function isReadOnly(): bool
    {
        return in_array($this->status, ['read_only', 'suspended', 'cancelled', 'closed'], true);
    }

    /** @return array<string,int> */
    public function usage(): array
    {
        $members = Membership::query()->where('cabinet_id', $this->id)->where('is_active', true);

        return [
            'users' => (clone $members)->count(),
            'doctors' => (clone $members)->whereIn('role', ['titulaire', 'collaborateur'])->count(),
            'storage_bytes' => (int) PatientFile::withoutGlobalScopes()->whereNull('deleted_at')->where('cabinet_id', $this->id)->sum('size'),
            'sms_month' => (int) -SmsCreditMovement::withoutGlobalScopes()->where('cabinet_id', $this->id)
                ->where('amount', '<', 0)->where('created_at', '>=', now()->startOfMonth())->sum('amount'),
            'sms_credits' => (int) $this->sms_credits,
        ];
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'memberships')->withPivot(['role', 'is_active'])->withTimestamps();
    }

    /** Cabinet setting with the platform default as fallback. */
    public function setting(string $key, mixed $default = null): mixed
    {
        return Arr::get($this->settings ?? [], $key, Arr::get(config('gesdoc.default_settings'), $key, $default));
    }

    /** @return array<string,mixed> */
    public function allSettings(): array
    {
        return array_replace_recursive(config('gesdoc.default_settings'), $this->settings ?? []);
    }

    /** Active doctors of the cabinet (titulaire + collaborateurs). */
    public function doctors()
    {
        return User::query()
            ->join('memberships', 'memberships.user_id', '=', 'users.id')
            ->where('memberships.cabinet_id', $this->id)
            ->where('memberships.is_active', true)
            ->whereIn('memberships.role', ['titulaire', 'collaborateur'])
            ->select('users.*', 'memberships.color as agenda_color', 'memberships.role as cabinet_role')
            ->orderBy('users.name');
    }
}
