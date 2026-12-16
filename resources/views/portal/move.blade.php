@extends('portal.layout')
@section('title', __('Déplacer le rendez-vous').' · '.$cabinet->name)
@section('content')
<form method="post" action="{{ route('appointments.move.store', $token) }}" class="card">
    @csrf
    <h1>{{ __('Déplacer le rendez-vous') }}</h1>
    <p class="muted">{{ __('Rendez-vous actuel : :d à :h.', ['d' => $appointment->starts_at->setTimezone($tz)->format('d/m/Y'), 'h' => $appointment->starts_at->setTimezone($tz)->format('H:i')]) }}</p>
    @error('start')<div class="alert ko">{{ $message }}</div>@enderror
    @if(empty($slots))
        <p>{{ __('Aucun autre créneau libre en ligne. Appelez le cabinet.') }}</p>
    @else
        @foreach($slots as $date => $list)
            <details @if($loop->first) open @endif>
                <summary>{{ \Carbon\CarbonImmutable::parse($date)->locale($ar ? 'ar' : 'fr')->translatedFormat('l j F') }}</summary>
                <div class="slots">
                    @foreach($list as $slot)
                        <label class="slot"><input type="radio" name="start" value="{{ $slot->toIso8601String() }}" required><span>{{ $slot->setTimezone($tz)->format('H:i') }}</span></label>
                    @endforeach
                </div>
            </details>
        @endforeach
        <p style="margin-top:16px"><button class="btn primary" type="submit">{{ __('Déplacer à ce créneau') }}</button>
        <a class="btn" href="{{ route('appointments.answer', $token) }}">{{ __('Annuler') }}</a></p>
    @endif
</form>
@endsection
