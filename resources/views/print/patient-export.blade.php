@extends('print.layout')
@php($types = ['medical' => 'Antécédents médicaux', 'surgical' => 'Antécédents chirurgicaux', 'family' => 'Antécédents familiaux', 'allergy' => 'Allergies', 'treatment' => 'Traitements en cours', 'vaccination' => 'Vaccinations', 'risk' => 'Facteurs de risque'])
@section('title', 'Dossier '.$patient->file_number)
@section('content')
<h2 style="border:none;margin-top:0">Dossier médical · {{ $patient->full_name }}</h2>
<table>
    <tr><th>N° de dossier</th><td>{{ $patient->file_number }}</td><th>Sexe</th><td>{{ $patient->sex }}</td></tr>
    <tr><th>Date de naissance</th><td>{{ $patient->birth_date?->format('d/m/Y') }} ({{ $patient->age }} ans)</td><th>CIN</th><td>{{ $patient->cin }}</td></tr>
    <tr><th>Téléphone</th><td>{{ $patient->phone }}</td><th>Couverture</th><td>{{ $patient->coverage_organism ?: $patient->coverage_type }} {{ $patient->coverage_number }}</td></tr>
    <tr><th>Adresse</th><td colspan="3">{{ $patient->address }} {{ $patient->city }}</td></tr>
</table>
@foreach($types as $key => $label)
    @php($items = $patient->history->where('type', $key))
    @if($items->isNotEmpty())
        <h2>{{ $label }}</h2>
        <ul>@foreach($items as $h)<li>{{ $h->label }}@if($h->date) ({{ $h->date->format('d/m/Y') }})@endif @if($h->note)— {{ $h->note }}@endif @unless($h->active)<em>(inactif)</em>@endunless</li>@endforeach</ul>
    @endif
@endforeach
<h2>Consultations</h2>
@forelse($patient->consultations as $c)
    <div class="box">
        <strong>{{ local_dt($c->started_at, 'd/m/Y H:i', $cabinet->timezone) }}</strong> · {{ $c->doctor?->displayName() }}
        @if($c->reason)<div><strong>Motif :</strong> {{ $c->reason }}</div>@endif
        @if($c->anamnesis)<div><strong>Anamnèse :</strong> {{ $c->anamnesis }}</div>@endif
        <div class="small">
            @if($c->bp_systolic)TA {{ $c->bp_systolic }}/{{ $c->bp_diastolic }} · @endif
            @if($c->pulse)Pouls {{ $c->pulse }} · @endif
            @if($c->temperature)T° {{ $c->temperature }} · @endif
            @if($c->weight)Poids {{ $c->weight }} kg · @endif
            @if($c->bmi)IMC {{ $c->bmi }} · @endif
            @if($c->spo2)SpO2 {{ $c->spo2 }} % · @endif
            @if($c->glycemia)Glycémie {{ $c->glycemia }} g/L @endif
        </div>
        @if($c->examination)<div><strong>Examen :</strong> {{ $c->examination }}</div>@endif
        @if($c->diagnosis)<div><strong>Diagnostic :</strong> {{ $c->diagnosis }} @if($c->icd10_codes)({{ implode(', ', $c->icd10_codes) }})@endif</div>@endif
        @if($c->plan)<div><strong>Conduite à tenir :</strong> {{ $c->plan }}</div>@endif
        @foreach($c->acts->whereNull('cancelled_at') as $a)<div class="small">Acte : {{ $a->label }} @if($a->details) — {{ collect($a->details)->map(fn ($v, $k) => $k.': '.$v)->implode(', ') }}@endif</div>@endforeach
        @foreach($c->addenda as $ad)<div class="small"><em>Note du {{ local_dt($ad->created_at, 'd/m/Y H:i', $cabinet->timezone) }} :</em> {{ $ad->body }}</div>@endforeach
    </div>
@empty
    <p>Aucune consultation.</p>
@endforelse
<h2>Ordonnances</h2>
@forelse($patient->prescriptions as $p)
    <div class="box"><strong>{{ $p->number }}</strong> · {{ local_dt($p->issued_at, 'd/m/Y', $cabinet->timezone) }}
        <ul>@foreach($p->lines as $l)<li>{{ $l->label }} — {{ $l->posology() }}</li>@endforeach</ul></div>
@empty
    <p>Aucune ordonnance.</p>
@endforelse
<h2>Certificats et courriers</h2>
@forelse($patient->documents as $d)
    <div class="box"><strong>{{ $d->number }} · {{ $d->title }}</strong> · {{ local_dt($d->issued_at, 'd/m/Y', $cabinet->timezone) }}<div style="white-space:pre-wrap">{{ $d->body }}</div></div>
@empty
    <p>Aucun document.</p>
@endforelse
<div class="foot">Export du {{ now($cabinet->timezone)->format('d/m/Y H:i') }} · {{ $cabinet->name }} · Document confidentiel (secret médical)</div>
@endsection
