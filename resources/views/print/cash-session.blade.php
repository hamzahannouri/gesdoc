@extends('print.layout')
@php($methods = ['cash' => 'Espèces', 'card' => 'Carte bancaire', 'cheque' => 'Chèque', 'transfer' => 'Virement'])
@section('title', 'Clôture de caisse')
@section('content')
<h2 style="border:none;margin-top:0">Caisse du {{ local_dt($session->opened_at, 'd/m/Y', $cabinet->timezone) }}</h2>
<p>Ouverte à {{ local_dt($session->opened_at, 'H:i', $cabinet->timezone) }} par {{ $session->openedBy?->name }}
@if($session->closed_at) · clôturée à {{ local_dt($session->closed_at, 'H:i', $cabinet->timezone) }} par {{ $session->closedBy?->name }}@else · <strong>non clôturée</strong>@endif</p>
<table>
    <tr><th>Mode</th><th class="right">Total</th></tr>
    @foreach($totals as $m => $v)<tr><td>{{ $methods[$m] ?? $m }}</td><td class="right">{{ mad($v) }}</td></tr>@endforeach
    <tr><th>Total encaissé</th><th class="right">{{ mad(array_sum($totals)) }}</th></tr>
</table>
<table>
    <tr><td>Fond de caisse</td><td class="right">{{ mad($session->opening_float_cents) }}</td></tr>
    <tr><td>Espèces attendues</td><td class="right">{{ mad($session->expected_cash_cents ?? $session->expectedCashCents()) }}</td></tr>
    @if($session->closed_at)
    <tr><td>Espèces comptées</td><td class="right">{{ mad($session->counted_cash_cents) }}</td></tr>
    <tr><th>Écart</th><th class="right">{{ mad($session->difference_cents) }}</th></tr>
    @if($session->difference_reason)<tr><td>Motif de l'écart</td><td>{{ $session->difference_reason }}</td></tr>@endif
    @endif
</table>
<h2>Détail des encaissements</h2>
<table>
    <thead><tr><th>Heure</th><th>Note</th><th>Patient</th><th>Mode</th><th class="right">Montant</th></tr></thead>
    @foreach($session->payments->sortBy('paid_at') as $p)
        <tr><td>{{ local_dt($p->paid_at, 'H:i', $cabinet->timezone) }}</td><td>{{ $p->invoice?->number }}</td><td>{{ $p->invoice?->patient?->full_name }}</td><td>{{ $methods[$p->method] ?? $p->method }}{{ $p->is_regularization ? ' (régul.)' : '' }}</td><td class="right">{{ mad($p->amount_cents) }}</td></tr>
    @endforeach
</table>
@endsection
