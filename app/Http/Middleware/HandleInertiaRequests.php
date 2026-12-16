<?php

namespace App\Http\Middleware;

use App\Http\Controllers\BrandingController;
use App\Http\Controllers\DictationController;
use App\Models\Cabinet;
use App\Support\CurrentCabinet;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\File;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        $current = app(CurrentCabinet::class);
        $user = $request->user();
        $locale = App::getLocale();

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'locale' => $locale,
            'dir' => $locale === 'ar' ? 'rtl' : 'ltr',
            'translations' => fn () => $this->translations($locale),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'display_name' => $user->displayName(),
                    'email' => $user->email,
                    'locale' => $user->locale,
                    'two_factor_enabled' => $user->hasEnabledTwoFactorAuthentication(),
                    'is_super_admin' => (bool) $user->is_super_admin,
                ] : null,
                'role' => $current->role()?->value,
                'role_label' => $current->role()?->label(),
                'abilities' => $current->membership()?->abilities() ?? [],
                'offline_allowed' => (bool) $current->membership()?->offline_allowed,
            ],
            'cabinet' => $current->cabinet() ? [
                'id' => $current->cabinet()->id,
                'name' => $current->cabinet()->name,
                'timezone' => $current->cabinet()->timezone,
                'metier' => $current->cabinet()->metier,
                'modules' => $current->cabinet()->modules(),
                'dictation' => DictationController::mode($current),
            ] : null,
            // Separate key: some pages pass their own `cabinet` prop, which would hide these.
            'cabinet_branding' => $current->cabinet() ? [
                'logo_url' => $current->cabinet()->logoUrl(),
                'color' => $current->cabinet()->brand_color,
            ] : null,
            // Branding of the sign-in pages, when the visitor came through /c/{slug}.
            'brand' => fn () => $user ? null : $this->brand($request),
            'subscription' => fn () => $this->subscription($current),
            'cabinets' => fn () => $user ? $user->memberships()->where('is_active', true)->with('cabinet:id,name')->get()
                ->map(fn ($m) => ['id' => $m->cabinet_id, 'name' => $m->cabinet->name, 'role' => $m->role])->values() : [],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }

    /**
     * Subscription banner for every member; plan details only for those who manage the team.
     *
     * @return array<string, mixed>|null
     */
    private function subscription(CurrentCabinet $current): ?array
    {
        $cabinet = $current->cabinet();
        $subscription = $cabinet?->subscription;
        if (! $subscription) {
            return null;
        }
        $details = $current->can('users.manage');

        return [
            'access' => $subscription->accessLevel(),
            'status' => $subscription->status,
            'period_end' => $subscription->current_period_end->toDateString(),
            'grace_ends_on' => $subscription->graceEndsOn()->toDateString(),
            'plan' => $details ? $subscription->plan->name : null,
            'billing_cycle' => $details ? $subscription->billing_cycle : null,
            'users' => $details ? ['used' => $cabinet->activeUsersCount(), 'max' => $cabinet->maxUsers()] : null,
        ];
    }

    /** @return array<string, mixed>|null */
    private function brand(Request $request): ?array
    {
        $id = $request->session()->get(BrandingController::SESSION_KEY);

        return is_int($id) ? Cabinet::query()->whereKey($id)->first()?->brand() : null;
    }

    /** @return array<string,string> */
    private function translations(string $locale): array
    {
        static $cache = [];
        if ($locale === 'fr') {
            return []; // keys are written in French
        }

        return $cache[$locale] ??= (File::exists($path = lang_path($locale.'.json'))
            ? json_decode(File::get($path), true) : []);
    }
}
