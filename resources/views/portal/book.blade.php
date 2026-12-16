@extends('portal.layout')
@section('title', __('Prendre rendez-vous').' · '.$cabinet->name)
@section('content')
<div class="card">
    <h1>{{ __('Prendre rendez-vous') }}</h1>
    <form method="get" action="{{ route('portal.book', $cabinet->slug) }}" class="grid {{ $doctors->count() > 1 && $types->count() > 1 ? 'two' : '' }}" style="margin-top:12px">
        @if($doctors->count() > 1)
        <div><label for="medecin">{{ __('Médecin') }}</label>
            <select id="medecin" name="medecin" onchange="this.form.submit()">
                <option value="">{{ __('Choisir') }}</option>
                @foreach($doctors as $d)<option value="{{ $d->id }}" @selected($doctor?->id === $d->id)>{{ $d->displayName() }}</option>@endforeach
            </select></div>
        @else<input type="hidden" name="medecin" value="{{ $doctors->first()->id }}">@endif
        @if($types->count() > 1)
        <div><label for="type">{{ __('Type de rendez-vous') }}</label>
            <select id="type" name="type" onchange="this.form.submit()">
                <option value="">{{ __('Choisir') }}</option>
                @foreach($types as $t)<option value="{{ $t->id }}" @selected($type?->id === $t->id)>{{ $t->name }} ({{ $t->duration_minutes }} min)</option>@endforeach
            </select></div>
        @else<input type="hidden" name="type" value="{{ $types->first()->id }}">@endif
        @if($doctors->count() === 1 || $types->count() === 1)
            <p class="muted" style="margin:0">{{ collect([$doctors->count() === 1 ? $doctors->first()->displayName() : null, $types->count() === 1 ? $types->first()->name.' ('.$types->first()->duration_minutes.' min)' : null])->filter()->implode(' · ') }}</p>
        @endif
        <noscript><button class="btn" type="submit">{{ __('Voir les créneaux') }}</button></noscript>
    </form>
</div>

@if($doctor && $type)
<form method="post" action="{{ route('portal.hold', $cabinet->slug) }}" class="card">
    @csrf
    <input type="hidden" name="doctor_id" value="{{ $doctor->id }}">
    <input type="hidden" name="type_id" value="{{ $type->id }}">
    <h2>{{ __('Choisissez un créneau') }}</h2>
    @error('start')<div class="alert ko">{{ $message }}</div>@enderror
    @if(empty($slots))
        <p class="muted">{{ __('Aucun créneau libre en ligne pour le moment. Appelez le cabinet.') }}</p>
    @else
        @foreach($slots as $date => $list)
            <details @if($loop->first) open @endif>
                <summary>{{ \Carbon\CarbonImmutable::parse($date)->locale($ar ? 'ar' : 'fr')->translatedFormat('l j F') }}</summary>
                <div class="slots">
                    @foreach($list as $slot)
                        <label class="slot"><input type="radio" name="start" value="{{ $slot->toIso8601String() }}" required @checked(old('start') === $slot->toIso8601String())><span>{{ $slot->setTimezone($tz)->format('H:i') }}</span></label>
                    @endforeach
                </div>
            </details>
        @endforeach

        <h2 style="margin-top:20px">{{ __('Vos coordonnées') }}</h2>
        <div class="grid two">
            <div><label for="last_name">{{ __('Nom') }}</label><input id="last_name" type="text" name="last_name" value="{{ old('last_name', $old['last_name'] ?? '') }}" required autocomplete="family-name">@error('last_name')<div class="err">{{ $message }}</div>@enderror</div>
            <div><label for="first_name">{{ __('Prénom') }}</label><input id="first_name" type="text" name="first_name" value="{{ old('first_name', $old['first_name'] ?? '') }}" required autocomplete="given-name">@error('first_name')<div class="err">{{ $message }}</div>@enderror</div>
            <div><label for="sex">{{ __('Sexe') }}</label>
                <select id="sex" name="sex" required>
                    <option value=""></option>
                    <option value="F" @selected(old('sex', $old['sex'] ?? '') === 'F')>{{ __('Femme') }}</option>
                    <option value="M" @selected(old('sex', $old['sex'] ?? '') === 'M')>{{ __('Homme') }}</option>
                </select>@error('sex')<div class="err">{{ $message }}</div>@enderror</div>
            <div><label for="phone">{{ __('Téléphone portable') }}</label><input id="phone" type="tel" dir="ltr" name="phone" value="{{ old('phone', $old['phone'] ?? '') }}" placeholder="06 12 34 56 78" required autocomplete="tel">@error('phone')<div class="err">{{ $message }}</div>@enderror</div>
        </div>
        <div class="grid" style="margin-top:12px">
            <label class="check"><input type="checkbox" name="reminders" value="1" @checked(old('reminders', $old['reminders'] ?? true))> {{ __('Je souhaite recevoir un rappel par SMS la veille du rendez-vous.') }}</label>
            <label class="check"><input type="checkbox" name="consent" value="1" required> {{ __('J\'accepte que le :cabinet enregistre mon nom et mon téléphone pour gérer mes rendez-vous.', ['cabinet' => $cabinet->name]) }}</label>
            @error('consent')<div class="err">{{ $message }}</div>@enderror
        </div>
        <p class="muted">{{ __('Vous allez recevoir un code par SMS pour confirmer votre numéro. Le motif de consultation n\'est pas demandé.') }}</p>
        <button class="btn primary" type="submit">{{ __('Recevoir le code') }}</button>
    @endif
</form>
@endif
@endsection
