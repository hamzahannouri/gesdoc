<!DOCTYPE html>
<html lang="{{ $ar ? 'ar' : 'fr' }}" dir="{{ $ar ? 'rtl' : 'ltr' }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>@yield('title', $cabinet->name)</title>
@hasSection('description')<meta name="description" content="@yield('description')">@endif
<style>
*{box-sizing:border-box}
body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#f5f6f8;color:#1f2937;margin:0;padding:16px;line-height:1.45}
.wrap{max-width:640px;margin:0 auto}
.card{background:#fff;border-radius:12px;padding:20px;box-shadow:0 1px 3px rgba(0,0,0,.08);margin-bottom:16px}
header.top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}
header.top a{color:#0f766e;text-decoration:none;font-size:14px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:0 0 12px}
.muted{color:#6b7280;font-size:14px}
.btn{display:inline-block;font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #d1d5db;background:#fff;color:#1f2937;cursor:pointer;text-decoration:none}
.btn.primary{background:#0f766e;color:#fff;border-color:#0f766e}
label{display:block;font-size:14px;margin-bottom:4px;color:#374151}
input[type=text],input[type=tel],select{width:100%;font:inherit;padding:9px 10px;border:1px solid #d1d5db;border-radius:8px;background:#fff}
.grid{display:grid;gap:12px}.two{grid-template-columns:1fr 1fr}
.check{display:flex;gap:8px;align-items:flex-start;font-size:14px}.check input{margin-top:3px}
.err{color:#b91c1c;font-size:13px;margin-top:4px}
.alert{padding:10px 12px;border-radius:8px;margin-bottom:12px;font-size:14px}
.alert.ko{background:#fef2f2;color:#991b1b}.alert.ok{background:#ecfdf5;color:#065f46}.alert.info{background:#eff6ff;color:#1e40af}
details{border-top:1px solid #e5e7eb;padding:8px 0}details summary{cursor:pointer;font-weight:600;font-size:15px}
.slots{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.slot input{position:absolute;opacity:0}.slot span{display:inline-block;padding:6px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:14px;direction:ltr}
.slot input:checked+span{background:#0f766e;color:#fff;border-color:#0f766e}.slot input:focus-visible+span{outline:2px solid #0f766e}
table.hours{width:100%;border-collapse:collapse;font-size:14px}table.hours td{padding:4px 0;border-bottom:1px solid #f3f4f6}table.hours td:last-child{text-align:end;direction:ltr}
footer{font-size:12px;color:#9ca3af;text-align:center;margin:24px 0}
</style>
</head>
<body>
<div class="wrap">
    <header class="top">
        <a href="{{ route('portal.show', $cabinet->slug) }}">{{ $cabinet->name }}</a>
        <a href="?lang={{ $ar ? 'fr' : 'ar' }}" lang="{{ $ar ? 'fr' : 'ar' }}">{{ $ar ? 'Français' : 'العربية' }}</a>
    </header>
    @if(session('portal_status'))<div class="alert ok">{{ session('portal_status') }}</div>@endif
    @yield('content')
    <footer>GesDoc</footer>
</div>
</body>
</html>
