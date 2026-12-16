<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property string $name
 * @property string|null $slug
 * @property string|null $logo_path
 * @property string|null $login_background_path
 * @property string|null $brand_color
 * @property int $sms_credits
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
 * @property Carbon|null $updated_at
 * @property-read Subscription|null $subscription
 * @property-read CabinetUsage|null $latestUsage
 * @property-read int|null $active_users
 */
class Cabinet extends Model
{
    protected $guarded = ['id'];

    /** Slugs that would be confusing as a login address. */
    public const RESERVED_SLUGS = ['admin', 'api', 'app', 'console', 'gesdoc', 'login', 'plateforme', 'portail', 'rdv', 'support', 'www'];

    protected static function booted(): void
    {
        static::creating(function (Cabinet $cabinet) {
            $cabinet->slug ??= static::uniqueSlug($cabinet->name);
        });
    }

    /** A free slug derived from a name: "Cabinet Dr Alami" → "cabinet-dr-alami", then "-2", "-3"… */
    public static function uniqueSlug(string $name, ?int $ignoreId = null): string
    {
        $base = Str::limit(Str::slug($name), 50, '') ?: 'cabinet';
        if (in_array($base, self::RESERVED_SLUGS, true)) {
            $base = 'cabinet-'.$base;
        }
        $slug = $base;
        for ($i = 2; static::query()->where('slug', $slug)->when($ignoreId, fn ($q) => $q->whereKeyNot($ignoreId))->exists(); $i++) {
            $slug = $base.'-'.$i;
        }

        return $slug;
    }

    /** Staff sign-in page of the cabinet. /c/{slug} itself is the patient portal. */
    public function loginUrl(): ?string
    {
        return $this->slug ? url('/c/'.$this->slug.'/connexion') : null;
    }

    public function logoUrl(): ?string
    {
        return $this->brandingUrl($this->logo_path, 'logo');
    }

    public function backgroundUrl(): ?string
    {
        return $this->brandingUrl($this->login_background_path, 'fond');
    }

    private function brandingUrl(?string $path, string $kind): ?string
    {
        if (! $path || ! $this->slug) {
            return null;
        }

        // The file name changes on every upload, so it doubles as a cache buster.
        return url("/c/{$this->slug}/{$kind}").'?v='.substr(md5($path), 0, 8);
    }

    /**
     * What a sign-in page may show about the cabinet. Nothing here is personal data.
     *
     * @return array{name: string, slug: string|null, logo_url: string|null, background_url: string|null, color: string|null}
     */
    public function brand(): array
    {
        return [
            'name' => $this->name,
            'slug' => $this->slug,
            'logo_url' => $this->logoUrl(),
            'background_url' => $this->backgroundUrl(),
            'color' => $this->brand_color,
        ];
    }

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

    /** Lot 2/3 features, now switched on as modules of the plan, the métier or the platform admin. */
    public const FEATURE_MODULES = ['sms_reminders' => 'rappels_sms', 'amo' => 'amo', 'advanced_stats' => 'stats_avancees'];

    public function hasFeature(string $feature): bool
    {
        return $this->hasModule(self::FEATURE_MODULES[$feature] ?? $feature);
    }

    /** Quota of the plan: max_users, max_doctors, storage_mb. Null means no limit. */
    public function limit(string $key): ?int
    {
        return match ($key) {
            'max_users' => $this->maxUsers(),
            // Without a subscription (cabinet created by hand), the cabinet setting applies.
            'storage_mb' => $this->subscription ? $this->subscription->plan?->storage_limit_mb : (int) $this->setting('storage_quota_mb'),
            default => null,
        };
    }

    public function isReadOnly(): bool
    {
        return in_array($this->accessLevel(), ['read_only', 'suspended'], true);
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

    public function canAddUser(): bool
    {
        $max = $this->maxUsers();

        return $max === null || $this->activeUsersCount() < $max;
    }
}
