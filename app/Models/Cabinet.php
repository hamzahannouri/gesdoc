<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Arr;

class Cabinet extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['settings' => 'array'];
    }

    /** @return HasMany<Membership, $this> */
    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    /** @return BelongsToMany<User, $this> */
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
