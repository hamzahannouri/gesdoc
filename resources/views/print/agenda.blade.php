@extends('print.layout')
@section('title', 'Agenda')
@section('content')
<h2 style="border:none;margin-top:0">Agenda du {{ $date->format('d/m/Y') }}@if($doctorName) · {{ $doctorName }}@endif</h2>
<table>
    <thead><tr><th>Heure</th><th>Médecin</th><th>Patient</th><th>Téléphone</th><th>Type</th><th>Statut</th></tr></thead>
    @forelse($appointments as $a)
        <tr><td>{{ local_dt($a->starts_at, 'H:i', $cabinet->timezone) }}–{{ local_dt($a->ends_at, 'H:i', $cabinet->timezone) }}</td><td>{{ $a->doctor?->displayName() }}</td><td>{{ $a->patient?->full_name }} <span class="small muted">{{ $a->patient?->file_number }}</span></td><td>{{ $a->patient?->phone }}</td><td>{{ $a->type?->name }}</td><td>{{ __('status.'.$a->status) }}</td></tr>
    @empty
        <tr><td colspan="6">Aucun rendez-vous.</td></tr>
    @endforelse
</table>
@endsection
