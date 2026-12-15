@extends('print.layout', ['pageSize' => 'A5'])
@php($rtl = $locale === 'ar')
@php($titles = ['medicaments' => $rtl ? 'وصفة طبية' : 'Ordonnance', 'biologie' => $rtl ? 'طلب تحاليل بيولوجية' : 'Demande d\'analyses biologiques', 'imagerie' => $rtl ? 'طلب فحص بالأشعة' : 'Demande d\'examen d\'imagerie'])
@section('title', $titles[$prescription->type] ?? 'Ordonnance')
@section('style')
@page{size:A5;margin:10mm}
.lines li{margin-bottom:10px}
.lines .label{font-weight:bold;font-size:13px}
@endsection
@section('content')
<div style="display:flex;justify-content:space-between">
    <div>
        <strong>{{ $patient->full_name }}</strong>
        @if($patient->last_name_ar)<div>{{ $patient->last_name_ar }} {{ $patient->first_name_ar }}</div>@endif
        <div class="small">
            @if($patient->age !== null){{ $rtl ? 'السن' : 'Âge' }} : {{ $patient->age }} {{ $rtl ? 'سنة' : 'ans' }}@endif
            @if($weight) · {{ $rtl ? 'الوزن' : 'Poids' }} : {{ rtrim(rtrim(number_format($weight, 1, ',', ''), '0'), ',') }} kg @endif
        </div>
    </div>
    <div style="text-align:end">
        {{ $cabinet->city ?: '' }}{{ $cabinet->city ? ', ' : '' }}{{ $rtl ? 'في' : 'le' }} {{ local_dt($prescription->issued_at, 'd/m/Y', $cabinet->timezone) }}
        <div class="small muted">N° {{ $prescription->number }}</div>
    </div>
</div>
<h2>{{ $titles[$prescription->type] ?? 'Ordonnance' }}</h2>
@if($prescription->replaces)
    <div class="small muted">{{ $rtl ? 'تلغي وتعوض الوصفة رقم' : 'Annule et remplace l\'ordonnance' }} {{ $prescription->replaces->number }}</div>
@endif
<ol class="lines">
@foreach($prescription->lines as $line)
    <li>
        <div class="label">{{ $line->label }}</div>
        @if($line->posology())<div>{{ $line->posology() }}</div>@endif
        @if($line->instructions)<div class="small">{{ $line->instructions }}</div>@endif
    </li>
@endforeach
</ol>
@if($prescription->notes)<div class="box">{{ $prescription->notes }}</div>@endif
<div class="sign"><div>{{ $rtl ? 'توقيع وختم الطبيب' : 'Signature et cachet du médecin' }}</div></div>
@include('print._verify', ['token' => $prescription->verify_token, 'locale' => $locale])
<div class="foot">{{ $cabinet->name }} · {{ $prescription->number }}</div>
@endsection
