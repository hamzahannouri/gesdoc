@php($statusLabel = ['due' => __('À payer'), 'pending' => __('Virement en vérification'), 'paid' => __('Payée'), 'void' => __('Annulée')][$invoice->status] ?? $invoice->status)
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{ __('Facture :n', ['n' => $invoice->number]) }}</title>
<style>
@page{size:A4;margin:14mm}
body{font-family:"DejaVu Sans","Noto Sans",Arial,sans-serif;color:#111;font-size:12px;line-height:1.45;margin:0;padding:16px}
h1{font-size:20px;margin:0}
.head{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #0f766e;padding-bottom:8px;margin-bottom:16px}
.muted{color:#555}
table{width:100%;border-collapse:collapse;margin-top:12px}
th,td{border:1px solid #ccc;padding:6px 8px;text-align:start}
th{background:#f3f4f6}
.right{text-align:end}
.box{border:1px solid #ccc;padding:8px;margin:12px 0}
.badge{display:inline-block;border:1px solid #0f766e;color:#0f766e;padding:2px 8px;font-weight:bold}
.void{border-color:#b91c1c;color:#b91c1c}
.toolbar{position:fixed;top:8px;right:8px}
@media print{.toolbar{display:none}body{padding:0}}
</style>
</head>
<body>
<div class="toolbar"><button onclick="window.print()">{{ __('Imprimer') }}</button></div>
<div class="head">
    <div>
        <h1>{{ $seller['name'] }}</h1>
        <div class="muted">{{ $seller['address'] }}</div>
        <div class="muted">ICE : {{ $seller['ice'] }}</div>
    </div>
    <div style="text-align:end">
        <h1>{{ __('Facture :n', ['n' => $invoice->number]) }}</h1>
        <div>{{ __('Date : :d', ['d' => $invoice->created_at->setTimezone('Africa/Casablanca')->format('d/m/Y')]) }}</div>
        <span class="badge {{ $invoice->status === 'void' ? 'void' : '' }}">{{ $statusLabel }}</span>
    </div>
</div>
<div class="box">
    <strong>{{ __('Client') }}</strong><br>
    {{ $cabinet->name }}<br>
    @if($cabinet->address){{ $cabinet->address }}<br>@endif
    @if($cabinet->city){{ $cabinet->city }}<br>@endif
    @if($cabinet->ice)ICE : {{ $cabinet->ice }}@endif
</div>
<table>
    <tr><th>{{ __('Désignation') }}</th><th>{{ __('Période') }}</th><th class="right">{{ __('Montant HT') }}</th></tr>
    <tr>
        <td>{{ $invoice->label }}</td>
        <td>{{ __('du :a au :b', ['a' => $invoice->period_start->format('d/m/Y'), 'b' => $invoice->period_end->format('d/m/Y')]) }}</td>
        <td class="right">{{ mad($invoice->amount_cents) }}</td>
    </tr>
    @if($invoice->discount_cents > 0)
    <tr><td colspan="2">{{ __('Remise') }}@if($invoice->promo_code) ({{ $invoice->promo_code }})@endif</td><td class="right">− {{ mad($invoice->discount_cents) }}</td></tr>
    @endif
    <tr><td colspan="2" class="right">{{ __('Total HT') }}</td><td class="right">{{ mad($invoice->amount_cents - $invoice->discount_cents) }}</td></tr>
    <tr><td colspan="2" class="right">{{ __('TVA :r %', ['r' => $vatRate]) }}</td><td class="right">{{ mad($invoice->tax_cents) }}</td></tr>
    <tr><th colspan="2" class="right">{{ __('Total TTC') }}</th><th class="right">{{ mad($invoice->total_cents) }}</th></tr>
</table>
@if($invoice->status === 'paid')
<p>{{ __('Payée le :d', ['d' => $invoice->paid_at->setTimezone('Africa/Casablanca')->format('d/m/Y')]) }}@if($invoice->payment_reference) · {{ __('Référence : :r', ['r' => $invoice->payment_reference]) }}@endif</p>
@endif
<p class="muted" style="margin-top:32px;font-size:10px">{{ __('Facture éditée par GesDoc. Mentions légales du vendeur à compléter avant la mise en vente.') }}</p>
</body>
</html>
