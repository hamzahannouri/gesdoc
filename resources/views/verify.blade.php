@php($ar = $locale === 'ar')
<!DOCTYPE html>
<html lang="{{ $locale }}" dir="{{ $ar ? 'rtl' : 'ltr' }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>GesDoc · {{ $ar ? 'التحقق من وثيقة' : 'Vérification de document' }}</title>
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#f5f6f8;color:#1f2937;margin:0;padding:24px}
.card{max-width:440px;margin:0 auto;background:#fff;border-radius:12px;padding:24px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.state{font-size:18px;font-weight:600;margin:0 0 16px;padding:10px 12px;border-radius:8px}
.ok{background:#ecfdf5;color:#065f46}.ko{background:#fef2f2;color:#991b1b}
dl{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:0}dt{color:#6b7280}dd{margin:0;font-weight:500}
.note{margin-top:20px;font-size:12px;color:#6b7280}
</style>
</head>
<body>
<div class="card">
    @if($valid)
        <p class="state ok">{{ $ar ? 'وثيقة صحيحة صادرة عن GesDoc' : 'Document authentique émis avec GesDoc' }}</p>
    @else
        <p class="state ko">{{ $ar ? 'هذه الوثيقة ملغاة' : 'Ce document a été annulé' }}@if($replacedBy) · {{ $ar ? 'عوّضتها الوثيقة رقم' : 'remplacé par le N°' }} {{ $replacedBy }}@endif</p>
    @endif
    <dl>
        <dt>{{ $ar ? 'النوع' : 'Type' }}</dt><dd>{{ $kind }}</dd>
        <dt>{{ $ar ? 'الرقم' : 'Numéro' }}</dt><dd dir="ltr">{{ $number }}</dd>
        <dt>{{ $ar ? 'التاريخ' : 'Date' }}</dt><dd>{{ $issuedAt }}</dd>
        <dt>{{ $ar ? 'الطبيب' : 'Médecin' }}</dt><dd>{{ $doctor }}</dd>
        <dt>{{ $ar ? 'العيادة' : 'Cabinet' }}</dt><dd>{{ $cabinet }}</dd>
        <dt>{{ $ar ? 'المريض' : 'Patient' }}</dt><dd>{{ $patient }}</dd>
        @foreach($details as [$label, $value])<dt>{{ $label }}</dt><dd>{{ $value }}</dd>@endforeach
    </dl>
    <p class="note">{{ $ar ? 'لا تعرض هذه الصفحة أي معلومة طبية. قارن المعطيات أعلاه مع الوثيقة الورقية.' : "Cette page n'affiche aucune information médicale. Comparez ces informations avec le document papier." }}</p>
</div>
</body>
</html>
