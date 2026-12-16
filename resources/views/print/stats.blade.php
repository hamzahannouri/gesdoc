@extends('print.layout')
@section('title', __('Statistiques'))
@section('content')
<h2 style="border:none;margin-top:0">{{ __('Statistiques du :from au :to', ['from' => \Illuminate\Support\Carbon::parse($report['period']['from'])->format('d/m/Y'), 'to' => \Illuminate\Support\Carbon::parse($report['period']['to'])->format('d/m/Y')]) }}@if($doctorName) · {{ $doctorName }}@endif</h2>
<table>
    <tr><td>{{ __('Consultations') }}</td><td class="right">{{ $report['totals']['consultations'] }}</td><td>{{ __('Encaissé') }}</td><td class="right">{{ mad($report['totals']['revenue_cents']) }}</td></tr>
    <tr><td>{{ __('Patients vus') }}</td><td class="right">{{ $report['totals']['patients_seen'] }}</td><td>{{ __('Facturé') }}</td><td class="right">{{ mad($report['totals']['invoiced_cents']) }}</td></tr>
    <tr><td>{{ __('Nouveaux patients') }}</td><td class="right">{{ $report['totals']['new_patients'] }}</td><td>{{ __('Part des organismes') }}</td><td class="right">{{ mad($report['totals']['organism_share_cents']) }}</td></tr>
    <tr><td>{{ __('Absences') }}</td><td class="right">{{ $report['totals']['no_shows'] }} / {{ $report['totals']['appointments'] }}</td><td>{{ __('Taux d’absence') }}</td><td class="right">{{ $report['totals']['no_show_rate'] !== null ? $report['totals']['no_show_rate'].' %' : '—' }}</td></tr>
</table>
<h2>{{ __('Encaissements par mode de paiement') }}</h2>
<table>
    @forelse($report['byMethod'] as $m => $v)<tr><td>{{ __($methods[$m] ?? $m) }}</td><td class="right">{{ mad($v) }}</td></tr>@empty<tr><td>—</td></tr>@endforelse
</table>
<h2>{{ __('Par médecin') }}</h2>
<table>
    <tr><th>{{ __('Médecin') }}</th><th class="right">{{ __('Consultations') }}</th><th class="right">{{ __('Nouveaux patients') }}</th><th class="right">{{ __('Absences') }}</th><th class="right">{{ __('Encaissé') }}</th></tr>
    @foreach($report['byDoctor'] as $d)<tr><td>{{ $d['name'] }}</td><td class="right">{{ $d['consultations'] }}</td><td class="right">{{ $d['new_patients'] }}</td><td class="right">{{ $d['no_shows'] }}</td><td class="right">{{ mad($d['revenue_cents']) }}</td></tr>@endforeach
</table>
<h2>{{ __('Par acte') }}</h2>
<table>
    <tr><th>{{ __('Code') }}</th><th>{{ __('Acte') }}</th><th class="right">{{ __('Nombre') }}</th><th class="right">{{ __('Total') }}</th></tr>
    @forelse($report['byAct'] as $a)<tr><td>{{ $a['code'] }}</td><td>{{ $a['label'] }}</td><td class="right">{{ $a['count'] }}</td><td class="right">{{ mad($a['total_cents']) }}</td></tr>@empty<tr><td colspan="4">—</td></tr>@endforelse
</table>
@isset($report['diagnoses'])
<h2>{{ __('Patientèle') }}</h2>
<table>
    <tr><th>{{ __('Tranche d’âge') }}</th><th class="right">{{ __('Femmes') }}</th><th class="right">{{ __('Hommes') }}</th></tr>
    @foreach($report['demographics']['bands'] as $b)<tr><td>{{ $b['band'] }}</td><td class="right">{{ $b['F'] }}</td><td class="right">{{ $b['M'] }}</td></tr>@endforeach
</table>
<table>
    <tr><th>{{ __('Code CIM-10') }}</th><th class="right">{{ __('Consultations') }}</th></tr>
    @forelse($report['diagnoses']['top'] as $d)<tr><td>{{ $d['code'] }}</td><td class="right">{{ $d['count'] }}</td></tr>@empty<tr><td colspan="2">—</td></tr>@endforelse
</table>
@endisset
<p class="foot">{{ __('Édité le :date', ['date' => now($cabinet->timezone)->format('d/m/Y H:i')]) }}</p>
@endsection
