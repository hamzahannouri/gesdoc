<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Auth\GoogleAuthController;
use App\Models\Cabinet;
use App\Services\Audit;
use App\Support\CurrentCabinet;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\File;
use Inertia\Inertia;
use Inertia\Response;
use Laravel\Fortify\Features;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Phase 2: per-cabinet identity (logo, login background, accent colour)
 * and the cabinet's own sign-in page at /c/{slug}.
 */
class BrandingController extends Controller
{
    public const SESSION_KEY = 'login_cabinet_id';

    private const KINDS = ['logo' => 'logo_path', 'fond' => 'login_background_path'];

    /** Sign-in page of one cabinet. */
    public function login(Request $request, string $slug): Response
    {
        $cabinet = Cabinet::query()->where('slug', $slug)->firstOrFail();
        $request->session()->put(self::SESSION_KEY, $cabinet->id);

        return Inertia::render('auth/login', [
            'canResetPassword' => Features::enabled(Features::resetPasswords()),
            'googleEnabled' => GoogleAuthController::enabled(),
            'status' => $request->session()->get('status'),
        ]);
    }

    /** Logo or background image. Public on purpose: it is shown before sign-in. */
    public function asset(string $slug, string $kind): StreamedResponse
    {
        $cabinet = Cabinet::query()->where('slug', $slug)->firstOrFail();
        $path = $cabinet->{self::KINDS[$kind]};
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, [
            'Cache-Control' => 'public, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function update(Request $request, CurrentCabinet $current): RedirectResponse
    {
        $cabinet = $current->cabinet();
        $data = $request->validate([
            'slug' => ['required', 'string', 'min:3', 'max:60', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
                Rule::notIn(Cabinet::RESERVED_SLUGS), Rule::unique('cabinets', 'slug')->ignore($cabinet->id)],
            'brand_color' => ['nullable', 'regex:/^#[0-9a-fA-F]{6}$/'],
            // SVG is refused on purpose: it can carry scripts.
            'logo' => ['nullable', File::image()->types(['png', 'jpg', 'jpeg', 'webp'])->max(1024)],
            'background' => ['nullable', File::image()->types(['png', 'jpg', 'jpeg', 'webp'])->max(4096)],
            'remove_logo' => ['boolean'],
            'remove_background' => ['boolean'],
        ], [
            'slug.regex' => __('Lettres minuscules, chiffres et tirets uniquement.'),
        ]);

        $color = $data['brand_color'] ?? null;
        $changes = ['slug' => $data['slug'], 'brand_color' => $color ? strtolower($color) : null];
        foreach (['logo' => 'logo_path', 'background' => 'login_background_path'] as $field => $column) {
            $file = $request->file($field);
            if ($file instanceof UploadedFile || $request->boolean('remove_'.$field)) {
                if ($cabinet->{$column}) {
                    Storage::disk('local')->delete($cabinet->{$column});
                }
                $changes[$column] = $file instanceof UploadedFile
                    ? $file->storeAs("cabinets/{$cabinet->id}/branding", $field.'-'.bin2hex(random_bytes(6)).'.'.$file->extension(), 'local')
                    : null;
            }
        }

        $cabinet->update($changes);
        Audit::log('settings.branding', $cabinet, ['fields' => array_keys($changes)]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Identité visuelle enregistrée.')]);

        return back();
    }
}
