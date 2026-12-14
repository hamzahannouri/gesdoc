<?php

namespace App\Http\Middleware;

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
            ] : null,
            'cabinets' => fn () => $user ? $user->memberships()->where('is_active', true)->with('cabinet:id,name')->get()
                ->map(fn ($m) => ['id' => $m->cabinet_id, 'name' => $m->cabinet->name, 'role' => $m->role])->values() : [],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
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
