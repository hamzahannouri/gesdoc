@extends('print.layout')
@section('title', $document->title)
@section('content')
<div style="text-align:end">{{ $cabinet->city ? $cabinet->city.', ' : '' }}{{ $locale === 'ar' ? 'في' : 'le' }} {{ local_dt($document->issued_at, 'd/m/Y', $cabinet->timezone) }}<div class="small muted">N° {{ $document->number }}</div></div>
<h2 style="text-align:center;border:none;font-size:16px">{{ $document->title }}</h2>
@if($document->recipient)<p><strong>{{ $locale === 'ar' ? 'إلى' : 'À l\'attention de' }} :</strong> {{ $document->recipient }}</p>@endif
<div style="white-space:pre-wrap;font-size:13px;margin-top:12px">{{ $document->body }}</div>
<div class="sign"><div>{{ $locale === 'ar' ? 'توقيع وختم الطبيب' : 'Signature et cachet du médecin' }}</div></div>
@include('print._verify', ['token' => $document->verify_token, 'locale' => $locale])
<div class="foot">{{ $cabinet->name }} · {{ $document->number }}</div>
@endsection
