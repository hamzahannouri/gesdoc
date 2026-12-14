@php($ar = $locale === 'ar')
<!DOCTYPE html>
<html lang="{{ $locale }}" dir="{{ $ar ? 'rtl' : 'ltr' }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>{{ $cabinet->name }} · {{ $ar ? 'موعدكم' : 'Votre rendez-vous' }}</title>
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#f5f6f8;color:#1f2937;margin:0;padding:24px}
.card{max-width:440px;margin:0 auto;background:#fff;border-radius:12px;padding:24px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
h1{font-size:18px;margin:0 0 16px}
.state{font-weight:600;margin:0 0 16px;padding:10px 12px;border-radius:8px}
.ok{background:#ecfdf5;color:#065f46}.ko{background:#fef2f2;color:#991b1b}.info{background:#eff6ff;color:#1e40af}
dl{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:0 0 20px}dt{color:#6b7280}dd{margin:0;font-weight:500}
form{display:inline}button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #d1d5db;background:#fff;cursor:pointer;margin:4px}
button.primary{background:#0f766e;color:#fff;border-color:#0f766e}
.note{margin-top:20px;font-size:12px;color:#6b7280}
</style>
</head>
<body>
<div class="card">
    <h1>{{ $cabinet->name }}</h1>
    @if($done === 'new' && $open)
        <p class="state ok">{{ $ar ? 'تم تسجيل موعدكم. احتفظوا بهذا الرابط للرجوع إليه.' : 'Votre rendez-vous est enregistré. Gardez ce lien pour le retrouver.' }}</p>
    @elseif($done === 'moved' && $open)
        <p class="state ok">{{ $ar ? 'تم تغيير موعدكم.' : 'Votre rendez-vous a été déplacé.' }}</p>
    @elseif($done === 'confirm' && $status === 'confirmed')
        <p class="state ok">{{ $ar ? 'شكرا، تم تأكيد موعدكم.' : 'Merci, votre rendez-vous est confirmé.' }}</p>
    @elseif($status === 'cancelled')
        <p class="state ko">{{ $ar ? 'تم إلغاء هذا الموعد.' : 'Ce rendez-vous est annulé.' }}</p>
    @elseif(! $open)
        <p class="state info">{{ $ar ? 'لم يعد بالإمكان تغيير هذا الموعد من هنا. اتصلوا بالعيادة.' : 'Ce rendez-vous ne peut plus être modifié ici. Appelez le cabinet.' }}</p>
    @elseif($status === 'confirmed')
        <p class="state ok">{{ $ar ? 'موعدكم مؤكد.' : 'Votre rendez-vous est confirmé.' }}</p>
    @endif
    <dl>
        <dt>{{ $ar ? 'التاريخ' : 'Date' }}</dt><dd>{{ $date }}</dd>
        <dt>{{ $ar ? 'الساعة' : 'Heure' }}</dt><dd dir="ltr">{{ $time }}</dd>
        @if($cabinet->address || $cabinet->city)<dt>{{ $ar ? 'العنوان' : 'Adresse' }}</dt><dd>{{ trim($cabinet->address.' '.$cabinet->city) }}</dd>@endif
        @if($cabinet->phone)<dt>{{ $ar ? 'الهاتف' : 'Téléphone' }}</dt><dd dir="ltr">{{ $cabinet->phone }}</dd>@endif
    </dl>
    @if($open)
        @if($status === 'planned')
            <form method="post" action="{{ route('appointments.answer.store', $token) }}">@csrf<input type="hidden" name="action" value="confirm"><button class="primary" type="submit">{{ $ar ? 'أؤكد حضوري' : 'Je confirme' }}</button></form>
        @endif
        <form method="post" action="{{ route('appointments.answer.store', $token) }}" onsubmit="return confirm('{{ $ar ? 'هل تريدون فعلا إلغاء الموعد؟' : 'Annuler vraiment ce rendez-vous ?' }}')">@csrf<input type="hidden" name="action" value="cancel"><button type="submit">{{ $ar ? 'ألغي الموعد' : 'J\'annule' }}</button></form>
        @if($canMove)
            <a href="{{ route('appointments.move', $token) }}" style="display:inline-block;margin:4px;padding:10px 16px;border-radius:8px;border:1px solid #d1d5db;color:#1f2937;text-decoration:none">{{ $ar ? 'تغيير الموعد' : 'Déplacer' }}</a>
        @endif
    @endif
    @unless($canMove)
    <p class="note">{{ $ar ? 'لتغيير الموعد، اتصلوا بالعيادة.' : 'Pour changer d\'horaire, appelez le cabinet.' }}</p>
    @endunless
</div>
</body>
</html>
