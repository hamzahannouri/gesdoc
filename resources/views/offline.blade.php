<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GesDoc · Hors ligne</title>
<style>
body{font-family:system-ui,Arial,sans-serif;margin:0;background:#f8fafc;color:#0f172a}
header{background:#b45309;color:#fff;padding:10px 16px}
main{max-width:960px;margin:0 auto;padding:16px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin:10px 0}
input,button{font-size:15px;padding:8px;border-radius:6px;border:1px solid #cbd5e1}
button{background:#24479B;color:#fff;border:none;cursor:pointer}
table{width:100%;border-collapse:collapse}td,th{padding:6px;border-bottom:1px solid #e2e8f0;text-align:start}
.muted{color:#64748b;font-size:13px}.allergy{color:#b91c1c;font-weight:600}
[dir=rtl] body{direction:rtl}
</style>
</head>
<body>
<header><strong>GesDoc</strong> · Mode hors ligne, lecture seule. Les modifications sont impossibles jusqu'au retour de la connexion.</header>
<main>
    <div class="card" id="unlock">
        <p>Saisissez votre code hors ligne pour ouvrir la copie de l'agenda du jour enregistrée sur ce poste.</p>
        <input id="pin" type="password" inputmode="numeric" autocomplete="off" placeholder="Code (6 chiffres)">
        <button id="open">Ouvrir</button>
        <p id="msg" class="muted"></p>
    </div>
    <div id="content" hidden></div>
</main>
<script src="/offline.js"></script>
</body>
</html>
