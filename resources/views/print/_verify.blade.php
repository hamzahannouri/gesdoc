@if(!empty($token))
<div class="verify">
    {!! \App\Support\Verification::qrSvg($token) !!}
    <div class="small muted">{{ ($locale ?? 'fr') === 'ar' ? 'للتحقق من صحة هذه الوثيقة، امسح الرمز' : 'Pour vérifier ce document, scannez le code' }}</div>
</div>
@endif
