<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use App\Services\Saas\CabinetProvisioner;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;

/** SP-01 and RG-COM-01: a doctor creates a cabinet online and starts a 14-day trial, no card asked. */
class RegisterController extends Controller
{
    public function create()
    {
        abort_unless(config('gesdoc.saas.signup_enabled'), 404);

        return Inertia::render('auth/register', [
            'trialDays' => (int) config('gesdoc.saas.trial_days'),
            'plans' => Plan::query()->where('public', true)->where('active', true)->orderBy('position')->get()->map->toOffer(),
        ]);
    }

    public function store(Request $request, CabinetProvisioner $provisioner)
    {
        abort_unless(config('gesdoc.saas.signup_enabled'), 404);
        $data = $request->validate([
            'cabinet_name' => ['required', 'string', 'max:150'],
            'city' => ['required', 'string', 'max:100'],
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'phone' => ['required', 'string', 'max:30', 'regex:/^[+0-9 ().-]{8,}$/'],
            'password' => ['required', 'confirmed', Password::defaults()],
        ], [
            'email.unique' => __('Un compte existe déjà avec cette adresse. Connectez-vous ou réinitialisez le mot de passe.'),
            'phone.regex' => __('Numéro de téléphone invalide.'),
        ]);
        $data['email'] = mb_strtolower($data['email']);

        $user = $provisioner->signUp($data);
        Auth::login($user);
        $request->session()->regenerate();

        return redirect()->route('onboarding.show');
    }
}
