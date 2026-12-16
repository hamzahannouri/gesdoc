<?php

namespace App\Services;

use App\Models\Act;
use App\Models\AppointmentType;
use App\Models\Cabinet;
use App\Models\DocumentTemplate;
use App\Models\Membership;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Creates a cabinet from the platform: cabinet, subscription, titulaire account and
 * default catalogue for its métier. The titulaire chooses a password from an emailed link;
 * the platform admin never knows it.
 */
class CabinetProvisioner
{
    /** Default document templates (FR/AR). Variables: see DocumentTemplate::VARIABLES. */
    public const DOCUMENT_TEMPLATES = [
        ['certificat', 'REPOS', 'Certificat de repos', 'fr', true,
            "Je soussigné(e), {{medecin.nom}}, certifie avoir examiné ce jour {{patient.nom_complet}}, né(e) le {{patient.date_naissance}}, et que son état de santé nécessite un repos de {{repos.jours}} jour(s), du {{repos.debut}} au {{repos.fin}} inclus, sauf complications.\n\nCertificat établi à la demande de l'intéressé(e) et remis en main propre pour servir et valoir ce que de droit.\n\nFait à {{cabinet.ville}}, le {{date}}."],
        ['certificat', 'REPOS-AR', 'شهادة طبية للراحة', 'ar', true,
            "أنا الموقع(ة) أسفله، {{medecin.nom}}، أشهد أنني فحصت اليوم {{patient.nom_complet}}، المزداد(ة) في {{patient.date_naissance}}، وأن حالته(ا) الصحية تستلزم راحة لمدة {{repos.jours}} يوم، من {{repos.debut}} إلى {{repos.fin}}، ما لم تطرأ مضاعفات.\n\nسلمت هذه الشهادة للمعني(ة) بالأمر بطلب منه(ا) للإدلاء بها عند الحاجة.\n\nحرر في {{cabinet.ville}}، بتاريخ {{date}}."],
        ['certificat', 'APTITUDE', "Certificat d'aptitude au sport", 'fr', false,
            "Je soussigné(e), {{medecin.nom}}, certifie avoir examiné ce jour {{patient.nom_complet}}, né(e) le {{patient.date_naissance}}, et n'avoir constaté à l'examen clinique aucune contre-indication apparente à la pratique du sport.\n\nCertificat établi à la demande de l'intéressé(e) et remis en main propre.\n\nFait à {{cabinet.ville}}, le {{date}}."],
        ['certificat', 'PRESENCE', 'Certificat de présence', 'fr', false,
            "Je soussigné(e), {{medecin.nom}}, certifie que {{patient.nom_complet}} s'est présenté(e) à mon cabinet ce jour, le {{date}}, pour une consultation médicale.\n\nFait à {{cabinet.ville}}, le {{date}}."],
        ['lettre', 'ORIENTATION', "Lettre d'orientation", 'fr', false,
            "Cher confrère, chère consœur,\n\nJe vous adresse {{patient.nom_complet}}, âgé(e) de {{patient.age}} ans, pour avis et prise en charge.\n\n{{resume}}\n\nJe vous remercie de bien vouloir me tenir informé(e) de votre avis.\n\nConfraternellement,\n{{medecin.nom}}"],
        ['lettre', 'ORIENTATION-AR', 'رسالة توجيه', 'ar', false,
            "زميلي العزيز، زميلتي العزيزة،\n\nأوجه إليكم {{patient.nom_complet}}، البالغ(ة) من العمر {{patient.age}} سنة، لإبداء الرأي والتكفل.\n\n{{resume}}\n\nأشكركم على إطلاعي على رأيكم.\n\nمع خالص التحيات،\n{{medecin.nom}}"],
        ];

    /** Default acts per métier: code, label, kind, key letter, price (centimes, to adjust by the cabinet). */
    public const ACTS = [
        'default' => [
            ['C', 'Consultation', 'consultation', 'C', 25000],
            ['CS', 'Consultation de contrôle', 'consultation', 'C', 15000],
        ],
        'generaliste' => [
            ['C', 'Consultation', 'consultation', 'C', 25000],
            ['CS', 'Consultation de contrôle', 'consultation', 'C', 15000],
            ['ECG', 'Électrocardiogramme', 'technique', 'K', 15000],
            ['INJ', 'Injection intramusculaire', 'technique', 'K', 5000],
            ['PST', 'Pansement simple', 'technique', 'K', 8000],
            ['VAC', 'Vaccination', 'vaccination', 'K', 10000],
        ],
        'dentiste' => [
            ['C', 'Consultation', 'consultation', 'C', 20000],
            ['DET', 'Détartrage', 'technique', 'D', 30000],
            ['SOIN', 'Soin de carie (composite)', 'technique', 'D', 40000],
            ['EXT', 'Extraction simple', 'chirurgie', 'D', 30000],
            ['DEV', 'Traitement de canal', 'technique', 'D', 100000],
            ['RAD', 'Radiographie rétro-alvéolaire', 'technique', 'Z', 10000],
        ],
        'kinesitherapeute' => [
            ['BIL', 'Bilan', 'consultation', 'C', 20000],
            ['SEA', 'Séance de rééducation', 'technique', 'AMK', 15000],
        ],
    ];

    /**
     * @param  array{name:string,city?:?string,phone?:?string,email?:?string,metier:string,extra_modules?:list<string>,
     *     plan_id:int,billing_cycle:string,trial_days?:?int,
     *     owner_name:string,owner_email:string,owner_phone?:?string,owner_title?:?string}  $data
     */
    public function create(array $data): Cabinet
    {
        $email = mb_strtolower($data['owner_email']);
        $existing = User::query()->where('email', $email)->first();
        if ($existing?->is_super_admin) {
            throw ValidationException::withMessages(['owner_email' => __('Un compte de la plateforme ne peut pas être membre d\'un cabinet.')]);
        }

        $cabinet = DB::transaction(function () use ($data, $email, $existing) {
            $cabinet = Cabinet::create([
                'name' => $data['name'],
                'city' => $data['city'] ?? null,
                'phone' => $data['phone'] ?? null,
                'email' => $data['email'] ?? null,
                'metier' => $data['metier'],
                'specialty' => config("saas.metiers.{$data['metier']}.label"),
                'extra_modules' => array_values($data['extra_modules'] ?? []),
                'timezone' => 'Africa/Casablanca',
                'locale' => 'fr',
                'settings' => [],
            ]);

            $plan = Plan::query()->findOrFail($data['plan_id']);
            $today = CarbonImmutable::today();
            $trialDays = $data['trial_days'] ?? null;
            $subscription = new Subscription([
                'plan_id' => $plan->id,
                'billing_cycle' => $data['billing_cycle'],
                'started_on' => $today,
            ]);
            if ($trialDays) {
                $subscription->status = 'trial';
                $subscription->current_period_end = $today->addDays($trialDays);
            } else {
                // No trial: the first period must be paid; until then the grace days apply.
                $subscription->status = 'active';
                $subscription->current_period_end = $today->subDay();
            }
            $cabinet->subscription()->save($subscription);

            $owner = $existing ?? User::create([
                'name' => $data['owner_name'],
                'email' => $email,
                'phone' => $data['owner_phone'] ?? null,
                'title' => $data['owner_title'] ?? null,
                'specialty' => $cabinet->specialty,
                'password' => Str::password(32),
                'locale' => 'fr',
                'current_cabinet_id' => $cabinet->id,
            ]);
            if (! $existing) {
                $owner->forceFill(['email_verified_at' => now()])->save();
            }
            $membership = Membership::create([
                'cabinet_id' => $cabinet->id,
                'user_id' => $owner->id,
                'role' => 'titulaire',
                'is_active' => true,
                'color' => '#0f766e',
            ]);

            app(CurrentCabinet::class)->runAs($cabinet, fn () => $this->seedDefaults($cabinet), $membership);

            return $cabinet;
        });

        // New account: the titulaire sets a password from the emailed link.
        if (! $existing) {
            Password::sendResetLink(['email' => $email]);
        }

        return $cabinet;
    }

    /** Appointment types, acts and document templates for a new cabinet (inside runAs). */
    public function seedDefaults(Cabinet $cabinet): void
    {
        foreach ([
            ['Consultation', 20, '#2563eb'],
            ['Contrôle', 15, '#16a34a'],
            ['Première consultation', 30, '#9333ea'],
        ] as $i => [$name, $minutes, $color]) {
            AppointmentType::create(['name' => $name, 'duration_minutes' => $minutes, 'color' => $color, 'position' => $i]);
        }

        foreach (self::ACTS[$cabinet->metier] ?? self::ACTS['default'] as [$code, $label, $kind, $letter, $price]) {
            Act::create(['code' => $code, 'label' => $label, 'kind' => in_array($kind, Act::KINDS, true) ? $kind : Act::KINDS[0], 'key_letter' => $letter, 'price_cents' => $price]);
        }

        self::seedDocumentTemplates();
    }

    public static function seedDocumentTemplates(): void
    {
        foreach (self::DOCUMENT_TEMPLATES as [$type, $code, $name, $lang, $rest, $body]) {
            DocumentTemplate::create(['type' => $type, 'code' => $code, 'name' => $name, 'language' => $lang, 'requires_rest_days' => $rest, 'body' => $body]);
        }
    }
}
