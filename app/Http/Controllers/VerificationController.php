<?php

namespace App\Http\Controllers;

use App\Models\MedicalDocument;
use App\Models\Prescription;
use App\Support\CurrentCabinet;
use Illuminate\Support\Str;

/**
 * OR-07: public page reached from the QR code printed on a prescription or certificate.
 * It confirms that the document exists and is still valid, without any medical content:
 * no medication, no diagnosis, only the patient's initials and year of birth.
 */
class VerificationController extends Controller
{
    public function show(string $token)
    {
        abort_unless(preg_match('/^[A-Za-z0-9]{32}$/', $token) === 1, 404);
        // The page is public: look the token up across cabinets, whoever is signed in.
        app(CurrentCabinet::class)->clear();

        $prescription = Prescription::withoutGlobalScopes()->with(['cabinet', 'doctor', 'patient', 'replacedBy'])
            ->where('verify_token', $token)->first();
        $document = $prescription ? null : MedicalDocument::withoutGlobalScopes()->with(['cabinet', 'doctor', 'patient'])
            ->where('verify_token', $token)->first();
        $item = $prescription ?? $document ?? abort(404);

        $locale = $item->language === 'ar' ? 'ar' : 'fr';
        $patient = $item->patient;
        $cabinet = $item->cabinet;
        $initials = collect([$patient->first_name, $patient->last_name])
            ->filter()->map(fn ($n) => Str::upper(Str::substr($n, 0, 1)).'.')->implode(' ');

        if ($prescription) {
            $kind = ['medicaments' => ['Ordonnance', 'وصفة طبية'], 'biologie' => ["Demande d'analyses", 'طلب تحاليل'], 'imagerie' => ["Demande d'imagerie", 'طلب فحص بالأشعة']][$prescription->type] ?? ['Ordonnance', 'وصفة طبية'];
            $valid = $prescription->status === 'issued';
            $replacedBy = $prescription->status === 'cancelled' ? $prescription->replacedBy?->number : null;
            $details = [[$locale === 'ar' ? 'عدد الأسطر' : 'Nombre de lignes', (string) $prescription->lines()->count()]];
        } else {
            $kind = [$document->title, $document->title];
            $valid = true;
            $replacedBy = null;
            $details = [];
            if ($document->rest_starts_on && $document->rest_days) {
                $end = $document->rest_starts_on->copy()->addDays($document->rest_days - 1);
                $details[] = [$locale === 'ar' ? 'مدة الراحة' : 'Repos', $document->rest_starts_on->format('d/m/Y').' → '.$end->format('d/m/Y').' ('.$document->rest_days.($locale === 'ar' ? ' يوم' : ' j').')'];
            }
        }

        return response()->view('verify', [
            'locale' => $locale,
            'kind' => $locale === 'ar' ? $kind[1] : $kind[0],
            'number' => $item->number,
            'issuedAt' => local_dt($item->issued_at, 'd/m/Y', $cabinet->timezone),
            'doctor' => $item->doctor->displayName(),
            'cabinet' => $cabinet->name.($cabinet->city ? ', '.$cabinet->city : ''),
            'patient' => trim($initials.($patient->birth_date ? ' · '.$patient->birth_date->format('Y') : '')),
            'valid' => $valid,
            'replacedBy' => $replacedBy,
            'details' => $details,
        ])->header('X-Robots-Tag', 'noindex, nofollow')
            ->header('Referrer-Policy', 'no-referrer')
            ->header('Cache-Control', 'no-store');
    }
}
