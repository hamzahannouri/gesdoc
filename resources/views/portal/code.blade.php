@extends('portal.layout')
@section('title', __('Code de confirmation').' · '.$cabinet->name)
@section('content')
<div class="card">
    <h1>{{ __('Code de confirmation') }}</h1>
    <p class="muted">{{ __('Nous avons envoyé un code à 6 chiffres au :phone. Il est valable 10 minutes.', ['phone' => $phone]) }}</p>
    <form method="post" action="{{ route('portal.verify', $cabinet->slug) }}" class="grid">
        @csrf
        <div><label for="code">{{ __('Code reçu par SMS') }}</label>
            <input id="code" type="text" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" required autofocus>
            @error('code')<div class="err">{{ $message }}</div>@enderror</div>
        <button class="btn primary" type="submit">{{ $purpose === 'book' ? __('Confirmer le rendez-vous') : __('Voir mes rendez-vous') }}</button>
    </form>
    <form method="post" action="{{ route('portal.resend', $cabinet->slug) }}" style="margin-top:12px">
        @csrf
        @error('phone')<div class="err">{{ $message }}</div>@enderror
        <button class="btn" type="submit">{{ __('Renvoyer le code') }}</button>
    </form>
</div>
@endsection
