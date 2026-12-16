@extends('portal.layout')
@section('title', $cabinet->name.($cabinet->specialty ? ' · '.$cabinet->specialty : '').($cabinet->city ? ' · '.$cabinet->city : ''))
@section('description', trim(($cabinet->specialty ?? '').' '.($cabinet->address ?? '').' '.($cabinet->city ?? '')))
@php($days = [1 => __('Lundi'), 2 => __('Mardi'), 3 => __('Mercredi'), 4 => __('Jeudi'), 5 => __('Vendredi'), 6 => __('Samedi'), 7 => __('Dimanche')])
@section('content')
<div class="card">
    <h1>{{ $cabinet->name }}</h1>
    @if($cabinet->specialty)<p class="muted" style="margin:0 0 12px">{{ $cabinet->specialty }}</p>@endif
    @if($cabinet->setting('portal_message'))<p>{{ $cabinet->setting('portal_message') }}</p>@endif
    <p style="margin:0 0 4px">{{ trim($cabinet->address.' '.$cabinet->city) }}</p>
    @if($cabinet->phone)<p style="margin:0 0 12px"><a href="tel:{{ preg_replace('/[^0-9+]/', '', $cabinet->phone) }}" dir="ltr">{{ $cabinet->phone }}</a></p>@endif
    <p style="display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 0">
        @if($booking)<a class="btn primary" href="{{ route('portal.book', $cabinet->slug) }}">{{ __('Prendre rendez-vous') }}</a>@endif
        @if($cabinet->setting('portal_map_url'))<a class="btn" href="{{ $cabinet->setting('portal_map_url') }}" target="_blank" rel="noopener noreferrer">{{ __('Plan d\'accès') }}</a>@endif
        <a class="btn" href="{{ route('portal.mine', $cabinet->slug) }}">{{ __('Mes rendez-vous') }}</a>
    </p>
</div>
@if($doctors->isNotEmpty())
<div class="card">
    <h2>{{ __('Horaires de consultation') }}</h2>
    @foreach($doctors as $doctor)
        @if($doctors->count() > 1)<p style="font-weight:600;margin:12px 0 4px">{{ $doctor->displayName() }}</p>@endif
        <table class="hours">
            @foreach($days as $n => $label)
                <tr><td>{{ $label }}</td><td>{{ $hours[$doctor->id][$n] ?? __('Fermé') }}</td></tr>
            @endforeach
        </table>
    @endforeach
</div>
@endif
@endsection
