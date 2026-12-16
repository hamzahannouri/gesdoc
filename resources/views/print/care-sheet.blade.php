@extends('print.layout', ['doctor' => $consultation->doctor])
@php($ar = $rtl ?? (($locale ?? 'fr') === 'ar'))
@php($acts = $consultation->acts)
@section('title', 'Récapitulatif feuille de soins')
@section('content')
<h2 style="border:none;margin-top:0">{{ $ar ? 'ملخص ورقة العلاج' : 'Récapitulatif à joindre à la feuille de soins' }}</h2>
<div class="box">
    <div><strong>{{ $ar ? 'المريض' : 'Patient' }} :</strong> {{ $patient->full_name }} · {{ $ar ? 'الملف' : 'Dossier' }} {{ $patient->file_number }}@if($patient->birth_date) · {{ $ar ? 'تاريخ الازدياد' : 'Né(e) le' }} {{ $patient->birth_date->format('d/m/Y') }}@endif @if($patient->cin) · CIN {{ $patient->cin }}@endif</div>
    <div><strong>{{ $ar ? 'الهيئة' : 'Organisme' }} :</strong> {{ $patient->organism?->name ?? ($patient->coverage_organism ?: '—') }}@if($patient->coverage_organism && $patient->organism && $patient->coverage_organism !== $patient->organism->name) ({{ $patient->coverage_organism }})@endif · {{ $ar ? 'رقم التسجيل' : 'N° d\'immatriculation' }} : {{ $patient->coverage_number ?: '—' }}</div>
    <div><strong>{{ $ar ? 'تاريخ العلاج' : 'Date des soins' }} :</strong> {{ local_dt($consultation->started_at, 'd/m/Y', $cabinet->timezone) }}</div>
</div>

<h2>{{ $ar ? 'الأعمال المنجزة' : 'Actes réalisés' }}</h2>
@if($acts->isEmpty())
    <p class="muted">{{ $ar ? 'لا توجد أعمال.' : 'Aucun acte enregistré pour cette consultation.' }}</p>
@else
<table>
    <thead><tr><th>Code</th><th>{{ $ar ? 'العمل' : 'Acte' }}</th><th>{{ $ar ? 'التسعير' : 'Cotation' }}</th><th class="right">{{ $ar ? 'العدد' : 'Qté' }}</th><th class="right">{{ $ar ? 'المبلغ' : 'Montant' }}</th></tr></thead>
    <tbody>
    @foreach($acts as $a)
        @php($cot = trim(($a->act?->key_letter ?? '').' '.($a->act?->coefficient !== null ? rtrim(rtrim(number_format((float) $a->act->coefficient, 2, ',', ''), '0'), ',') : '')))
        <tr><td>{{ $a->code }}</td><td>{{ $a->label }}</td><td>{{ $cot ?: '—' }}</td><td class="right">{{ $a->quantity }}</td><td class="right">{{ mad($a->totalCents()) }}</td></tr>
    @endforeach
    </tbody>
    <tfoot><tr><th colspan="4" class="right">Total</th><th class="right">{{ mad($acts->sum(fn ($a) => $a->totalCents())) }}</th></tr></tfoot>
</table>
@endif

@foreach($consultation->prescriptions as $p)
    <h2>{{ $ar ? 'الوصفة' : 'Ordonnance' }} {{ $p->number }}@if($p->type !== 'medicaments') ({{ $p->type }})@endif</h2>
    <table>
        <thead><tr><th>{{ $ar ? 'البيان' : 'Désignation' }}</th><th>{{ $ar ? 'الجرعة' : 'Posologie' }}</th>@if($p->type === 'medicaments')<th class="right">PPV</th>@endif</tr></thead>
        <tbody>
        @foreach($p->lines as $l)
            <tr><td>{{ $l->label }}</td><td>{{ $l->posology() }}</td>@if($p->type === 'medicaments')<td class="right">{{ $l->medication?->ppv_cents ? mad($l->medication->ppv_cents) : '—' }}</td>@endif</tr>
        @endforeach
        </tbody>
    </table>
@endforeach

<p class="small muted">{{ $ar ? 'يُرفق هذا الملخص بورقة العلاج الخاصة بالهيئة. الإرسال يبقى ورقيا.' : 'À reporter sur la feuille de soins de l\'organisme ou à y joindre. La transmission à l\'organisme reste sur papier.' }}</p>
<div class="sign"><div>{{ $ar ? 'توقيع وختم الطبيب' : 'Signature et cachet du médecin' }}</div></div>
@endsection
