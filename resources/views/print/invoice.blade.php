@extends('print.layout', ['doctor' => $invoice->doctor])
@php($methods = ['cash' => 'Espèces', 'card' => 'Carte bancaire', 'cheque' => 'Chèque', 'transfer' => 'Virement'])
@section('title', 'Note d\'honoraires '.$invoice->number)
@section('content')
<div style="display:flex;justify-content:space-between">
    <div>
        <h2 style="border:none;margin-top:0">Note d'honoraires N° {{ $invoice->number }}</h2>
        <div>Date : {{ local_dt($invoice->issued_at, 'd/m/Y H:i', $cabinet->timezone) }}</div>
    </div>
    <div class="small" style="text-align:end">
        @if($cabinet->ice)ICE : {{ $cabinet->ice }}<br>@endif
        @if($cabinet->tax_id)IF : {{ $cabinet->tax_id }}<br>@endif
    </div>
</div>
@if($invoice->status === 'cancelled')<div class="cancelled">ANNULÉE PAR AVOIR</div>@endif
<div class="box"><strong>Patient :</strong> {{ $invoice->patient->full_name }} · Dossier {{ $invoice->patient->file_number }}@if($invoice->patient->coverage_type !== 'none') · Couverture : {{ $invoice->patient->coverage_organism ?: $invoice->patient->coverage_type }} {{ $invoice->patient->coverage_number }}@endif</div>
<table>
    <thead><tr><th>Code</th><th>Acte</th><th class="right">Qté</th><th class="right">Prix unitaire</th><th class="right">Montant</th></tr></thead>
    <tbody>
    @foreach($invoice->lines as $line)
        <tr><td>{{ $line->code }}</td><td>{{ $line->label }}</td><td class="right">{{ $line->quantity }}</td><td class="right">{{ mad($line->unit_price_cents) }}</td><td class="right">{{ mad($line->total_cents) }}</td></tr>
    @endforeach
    </tbody>
    <tfoot>
        <tr><td colspan="4" class="right">Sous-total</td><td class="right">{{ mad($invoice->subtotal_cents) }}</td></tr>
        @if($invoice->discount_cents > 0)<tr><td colspan="4" class="right">Remise ({{ $invoice->discount_reason }})</td><td class="right">− {{ mad($invoice->discount_cents) }}</td></tr>@endif
        <tr><th colspan="4" class="right">Total</th><th class="right">{{ mad($invoice->total_cents) }}</th></tr>
    </tfoot>
</table>
@if($invoice->payments->isNotEmpty())
<h2>Paiements</h2>
<table>
    <thead><tr><th>Date</th><th>Mode</th><th>Référence</th><th class="right">Montant</th></tr></thead>
    @foreach($invoice->payments as $p)
        <tr><td>{{ local_dt($p->paid_at, 'd/m/Y H:i', $cabinet->timezone) }}</td><td>{{ $methods[$p->method] ?? $p->method }}{{ $p->is_regularization ? ' (régularisation)' : '' }}</td><td>{{ $p->reference }}</td><td class="right">{{ mad($p->amount_cents) }}</td></tr>
    @endforeach
</table>
@endif
@foreach($invoice->creditNotes as $cn)
    <p class="small">Avoir {{ $cn->number }} : {{ mad($cn->amount_cents) }} · {{ $cn->reason }}</p>
@endforeach
<p><strong>Reste à payer : {{ mad($invoice->dueCents()) }}</strong></p>
@if(($cabinet->setting('vat_mode')) === 'exempt')<p class="small muted">Régime de TVA : selon le paramétrage du cabinet (exonéré).</p>@endif
<div class="sign"><div>Signature et cachet</div></div>
@endsection
