@php($rtl = ($locale ?? 'fr') === 'ar')
@php($accent = $cabinet->brand_color ?: '#24479B')
@php($logo = $cabinet->logoUrl())
<!DOCTYPE html>
<html lang="{{ $locale ?? 'fr' }}" dir="{{ $rtl ? 'rtl' : 'ltr' }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>@yield('title') · {{ $cabinet->name }}</title>
<style>
@page{size:{{ $pageSize ?? 'A4' }};margin:12mm}
*{box-sizing:border-box}
body{font-family:"DejaVu Sans","Noto Sans","Noto Naskh Arabic",Arial,sans-serif;color:#111;font-size:12px;line-height:1.45;margin:0;padding:16px}
h1{font-size:18px;margin:0 0 4px}
h2{font-size:14px;margin:18px 0 6px;border-bottom:1px solid #ccc;padding-bottom:2px}
.head{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid {{ $accent }};padding-bottom:8px;margin-bottom:12px}
.head .doc{font-size:13px}
.head .brand{display:flex;gap:10px;align-items:flex-start}
.head .logo{max-height:18mm;max-width:40mm;object-fit:contain}
.muted{color:#555}
.small{font-size:10px}
table{width:100%;border-collapse:collapse;margin-top:6px}
th,td{border:1px solid #ccc;padding:4px 6px;text-align:start;vertical-align:top}
th{background:#f3f4f6}
.right{text-align:end}
.box{border:1px solid #ccc;padding:8px;margin:8px 0}
.sign{margin-top:36px;display:flex;justify-content:flex-end}
.sign div{width:45%;border-top:1px solid #999;padding-top:4px;text-align:center}
.verify{display:flex;align-items:center;gap:8px;margin-top:10px}
.verify svg{width:22mm;height:22mm}
.foot{margin-top:24px;border-top:1px solid #ccc;padding-top:6px;font-size:10px;color:#555}
.cancelled{color:#b91c1c;font-weight:bold;font-size:16px;border:2px solid #b91c1c;padding:4px 8px;display:inline-block;margin:6px 0}
.toolbar{position:fixed;top:8px;inset-inline-end:8px}
.toolbar button{padding:6px 12px;font-size:13px;cursor:pointer}
@media print{.toolbar{display:none}body{padding:0}}
@yield('style')
</style>
</head>
<body>
<div class="toolbar"><button onclick="window.print()">{{ $rtl ? 'طباعة' : 'Imprimer' }}</button></div>
<div class="head">
    <div class="brand">
    @if($logo)<img class="logo" src="{{ $logo }}" alt="">@endif
    <div>
        <h1>{{ $cabinet->name }}</h1>
        @isset($doctor)
            <div class="doc"><strong>{{ $doctor->displayName() }}</strong>@if($doctor->specialty ?? $cabinet->specialty) · {{ $doctor->specialty ?? $cabinet->specialty }}@endif</div>
            <div class="small muted">
                @if($doctor->ordre_number ?? $cabinet->ordre_number){{ $rtl ? 'رقم الهيئة' : 'N° Ordre' }} : {{ $doctor->ordre_number ?? $cabinet->ordre_number }}@endif
                @if($doctor->inpe ?? $cabinet->inpe) · INPE : {{ $doctor->inpe ?? $cabinet->inpe }}@endif
            </div>
        @endisset
    </div>
    </div>
    <div class="small" style="text-align:end">
        @if($cabinet->address){{ $cabinet->address }}<br>@endif
        @if($cabinet->city){{ $cabinet->city }}<br>@endif
        @if($cabinet->phone){{ $rtl ? 'الهاتف' : 'Tél.' }} : {{ $cabinet->phone }}<br>@endif
        @if($cabinet->email){{ $cabinet->email }}@endif
    </div>
</div>
@yield('content')
</body>
</html>
