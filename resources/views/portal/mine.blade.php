@extends('portal.layout')
@section('title', __('Mes rendez-vous').' · '.$cabinet->name)
@section('content')
<div class="card">
    <h1>{{ __('Mes rendez-vous') }}</h1>
    @if($appointments === null)
        <p class="muted">{{ __('Indiquez le numéro donné au cabinet. Vous recevrez un code par SMS pour voir vos prochains rendez-vous.') }}</p>
        <form method="post" action="{{ route('portal.mine.request', $cabinet->slug) }}" class="grid">
            @csrf
            <div><label for="phone">{{ __('Téléphone portable') }}</label><input id="phone" type="tel" dir="ltr" name="phone" value="{{ old('phone') }}" required autocomplete="tel">
                @error('phone')<div class="err">{{ $message }}</div>@enderror</div>
            <button class="btn primary" type="submit">{{ __('Recevoir le code') }}</button>
        </form>
    @elseif($appointments->isEmpty())
        <p>{{ __('Aucun rendez-vous à venir avec ce numéro.') }}</p>
        @if($booking)<a class="btn primary" href="{{ route('portal.book', $cabinet->slug) }}">{{ __('Prendre rendez-vous') }}</a>@endif
    @else
        @foreach($appointments as $a)
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-top:1px solid #e5e7eb;padding:10px 0">
                <div>
                    <div style="font-weight:600">{{ $a->starts_at->setTimezone($tz)->locale($ar ? 'ar' : 'fr')->translatedFormat('l j F') }} · <span dir="ltr">{{ $a->starts_at->setTimezone($tz)->format('H:i') }}</span></div>
                    <div class="muted">{{ $a->patient->first_name }} · {{ $a->doctor->displayName() }}</div>
                </div>
                <a class="btn" href="{{ route('appointments.answer', $a->reminder_token) }}">{{ __('Gérer') }}</a>
            </div>
        @endforeach
    @endif
</div>
@endsection
