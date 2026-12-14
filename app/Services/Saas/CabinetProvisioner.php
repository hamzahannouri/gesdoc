<?php

namespace App\Services\Saas;

use App\Models\Act;
use App\Models\AppointmentType;
use App\Models\Cabinet;
use App\Models\DocumentTemplate;
use App\Models\Membership;
use App\Models\Plan;
use App\Models\User;
use App\Services\Audit;
use App\Services\Reminders\ReminderService;
use App\Support\CurrentCabinet;
use Illuminate\Support\Facades\DB;

/** SP-01: creates a cabinet with its first doctor and starter catalogues, in trial (RG-COM-01). */
class CabinetProvisioner
{
    public function __construct(private CurrentCabinet $current) {}

    /** @param array{cabinet_name:string,city:?string,name:string,email:string,phone:?string,password:string} $data */
    public function signUp(array $data): User
    {
        return DB::transaction(function () use ($data) {
            $cabinet = Cabinet::create([
                'name' => $data['cabinet_name'],
                'city' => $data['city'] ?? null,
                'phone' => $data['phone'] ?? null,
                'email' => mb_strtolower($data['email']),
                'status' => 'trial',
                'plan_id' => Plan::query()->where('code', config('gesdoc.saas.trial_plan'))->value('id'),
                'trial_ends_at' => now()->addDays((int) config('gesdoc.saas.trial_days')),
                'status_changed_at' => now(),
            ]);
            $user = User::create([
                'name' => $data['name'],
                'email' => mb_strtolower($data['email']),
                'phone' => $data['phone'] ?? null,
                'title' => 'Dr',
                'password' => $data['password'],
                'locale' => app()->getLocale() === 'ar' ? 'ar' : 'fr',
                'current_cabinet_id' => $cabinet->id,
            ]);

            $this->current->runAs($cabinet, function () use ($cabinet, $user) {
                $membership = Membership::create(['cabinet_id' => $cabinet->id, 'user_id' => $user->id, 'role' => 'titulaire', 'is_active' => true, 'color' => '#2563eb']);
                $this->catalogues();
                $trialSms = (int) config('gesdoc.saas.trial_sms');
                if ($trialSms > 0) {
                    app(ReminderService::class)->addCredits($trialSms, __('SMS offerts pendant l\'essai'));
                }
                Audit::log('saas.signup', $cabinet, ['plan' => $cabinet->plan?->code], $cabinet->id);
            });

            return $user;
        });
    }

    /**
     * Appointment types, acts and document templates every cabinet starts with.
     * Must run inside CurrentCabinet::runAs(). Prices are starting points the cabinet edits (SP-02).
     *
     * @return array<string,AppointmentType>
     */
    public function catalogues(): array
    {
        // Appointment types (RG-AG-02 default durations).
        $types = [];
        foreach ([
            ['Consultation', 20, '#2563eb'],
            ['Contrôle', 15, '#16a34a'],
            ['Première consultation', 30, '#9333ea'],
            ['Vaccination', 15, '#0891b2'],
            ['Petite chirurgie', 30, '#ea580c'],
        ] as $i => [$name, $minutes, $color]) {
            $types[$name] = AppointmentType::create(['name' => $name, 'duration_minutes' => $minutes, 'color' => $color, 'position' => $i]);
        }

        // Act catalogue. Prices are fictional (in cents).
        foreach ([
            ['C', 'Consultation', 'consultation', 'C', 25000, 20000, 30000],
            ['CS', 'Consultation de contrôle', 'consultation', 'C', 15000, 0, 20000],
            ['CN', 'Consultation de nuit / dimanche', 'consultation', 'C', 35000, 30000, 40000],
            ['ECG', 'Électrocardiogramme', 'technique', 'K', 15000, null, null],
            ['GLY', 'Glycémie capillaire', 'technique', 'K', 3000, null, null],
            ['INJ', 'Injection intramusculaire', 'technique', 'K', 5000, null, null],
            ['PST', 'Pansement simple', 'technique', 'K', 8000, 5000, 15000],
            ['VAC', 'Vaccination', 'vaccination', 'K', 10000, null, null],
            ['SUT', 'Suture de plaie simple', 'chirurgie', 'K', 30000, 20000, 50000],
            ['VERR', 'Ablation de verrue', 'chirurgie', 'K', 25000, null, null],
        ] as [$code, $label, $kind, $letter, $price, $min, $max]) {
            Act::create(['code' => $code, 'label' => $label, 'kind' => $kind, 'key_letter' => $letter, 'price_cents' => $price, 'min_price_cents' => $min, 'max_price_cents' => $max]);
        }

        // Document templates (FR/AR). Variables: see DocumentTemplate::VARIABLES.
        $templates = [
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
        foreach ($templates as [$type, $code, $name, $lang, $rest, $body]) {
            DocumentTemplate::create(['type' => $type, 'code' => $code, 'name' => $name, 'language' => $lang, 'requires_rest_days' => $rest, 'body' => $body]);
        }

        return $types;
    }
}
