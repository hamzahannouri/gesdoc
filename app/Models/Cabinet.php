<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $name
 * @property string $specialty
 * @property string $metier
 * @property list<string>|null $extra_modules
 * @property string|null $city
 * @property string|null $address
 * @property string|null $phone
 * @property string|null $email
 * @property string $timezone
 * @property string $locale
 * @property array<string, mixed>|null $settings
 * @property Carbon|null $created_at
 * @property-read Subscription|null $subscription
 * @property-read CabinetUsage|null $latestUsage
 * @property-read int|null $active_users
 */
class Cabinet extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['settings' => 'array', 'extra_modules' => 'array'];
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

    /** @return HasOne<Subscription, $this> */
    public function subscription(): HasOne
    {
        return $this->hasOne(Subscription::class);
    }

    /** @return HasMany<CabinetUsage, $this> */
    public function usages(): HasMany
    {
        return $this->hasMany(CabinetUsage::class);
    }

    /** @return HasOne<CabinetUsage, $this> */
    public function latestUsage(): HasOne
    {
        return $this->hasOne(CabinetUsage::class)->latestOfMany('measured_at');
    }

    public function metierLabel(): string
    {
        return (string) config("saas.metiers.{$this->metier}.label", $this->metier);
    }

    /**
     * Modules switched on: core + plan + métier + extras chosen by the platform admin.
     * Modules not built yet stay listed so the menu can announce them.
     *
     * @return list<string>
     */
    public function modules(): array
    {
        // A cabinet created by hand, without subscription, keeps every module that exists.
        if (! $this->subscription) {
            return array_keys(array_filter(config('saas.modules'), fn ($m) => $m['available']));
        }
        $plan = $this->subscription->plan;

        return array_values(array_unique([
            ...config('saas.core_modules'),
            ...($plan->modules ?? []),
            ...config("saas.metiers.{$this->metier}.modules", []),
            ...($this->extra_modules ?? []),
        ]));
    }

    public function hasModule(string $module): bool
    {
        return in_array($module, $this->modules(), true);
    }

    /** Access level from the subscription. A cabinet without one (created by hand) keeps full access. */
    public function accessLevel(): string
    {
        return $this->subscription?->accessLevel() ?? 'full';
    }

    public function activeUsersCount(): int
    {
        return $this->memberships()->where('is_active', true)->count();
    }

    public function maxUsers(): ?int
    {
        return $this->subscription?->plan?->max_users;
    }

    public function canAddUser(): bool
    {
        $max = $this->maxUsers();

        return $max === null || $this->activeUsersCount() < $max;
    }
}
