<?php

namespace Database\Seeders;

use App\Models\Act;
use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\Cabinet;
use App\Models\Consultation;
use App\Models\DoctorSchedule;
use App\Models\DocumentTemplate;
use App\Models\MedicalHistory;
use App\Models\Membership;
use App\Models\Patient;
use App\Models\PrescriptionTemplate;
use App\Services\Sequence;
use Carbon\CarbonImmutable;

/**
 * Settings, catalogues and fictional patients for one demo cabinet.
 * Runs inside CurrentCabinet::runAs(), so cabinet_id is filled in automatically.
 *
 * @param  array<string, Membership>  $members
 */
class DemoCabinetSeeder
{
    public function run(Cabinet $cabinet, array $members): void
    {
        $tz = $cabinet->timezone;
        $doctor = $members['titulaire']->user;
        $collab = $members['collaborateur']->user;
        $assistant = $members['assistante']->user;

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

        // Doctor schedules: Mon–Fri 09:00–12:30 and 14:30–18:30, Sat 09:00–13:00.
        foreach ([$doctor, $collab] as $d) {
            foreach (range(1, 5) as $weekday) {
                DoctorSchedule::create(['doctor_id' => $d->id, 'weekday' => $weekday, 'starts_at' => '09:00', 'ends_at' => '12:30']);
                DoctorSchedule::create(['doctor_id' => $d->id, 'weekday' => $weekday, 'starts_at' => '14:30', 'ends_at' => '18:30']);
            }
            DoctorSchedule::create(['doctor_id' => $d->id, 'weekday' => 6, 'starts_at' => '09:00', 'ends_at' => '13:00']);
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

        PrescriptionTemplate::create([
            'doctor_id' => $doctor->id,
            'name' => 'Angine bactérienne adulte',
            'type' => 'medicaments',
            'lines' => [
                ['label' => 'Amoxicilline 1 g, comprimé', 'dose' => '1 comprimé', 'frequency' => '2 fois par jour', 'moment' => 'au milieu des repas', 'duration' => '6 jours'],
                ['label' => 'Paracétamol 1 g, comprimé', 'dose' => '1 comprimé', 'frequency' => '3 fois par jour si fièvre', 'moment' => '', 'duration' => '5 jours'],
            ],
        ]);
        PrescriptionTemplate::create([
            'doctor_id' => $doctor->id,
            'name' => 'Bilan diabète annuel',
            'type' => 'biologie',
            'lines' => [
                ['label' => 'Glycémie à jeun'], ['label' => 'Hémoglobine glyquée (HbA1c)'],
                ['label' => 'Créatininémie'], ['label' => 'Bilan lipidique'],
            ],
        ]);

        // Fictional patients.
        $people = [
            ['EL IDRISSI', 'Fatima', 'الإدريسي', 'فاطمة', 'F', '1968-03-12', 'BE123456', '+212661000001', 'amo_cnss', 'Casablanca', [
                ['medical', 'Diabète de type 2', 'E11'], ['medical', 'Hypertension artérielle', 'I10'],
                ['allergy', 'Pénicilline', null], ['treatment', 'Metformine 850 mg, 2 fois par jour', null],
            ]],
            ['BENJELLOUN', 'Omar', 'بنجلون', 'عمر', 'M', '1985-07-22', 'BK654321', '+212662000002', 'cnops', 'Casablanca', [
                ['medical', 'Asthme', 'J45'], ['family', 'Père : infarctus à 55 ans', null], ['risk', 'Tabac, 10 paquets-années', null],
            ]],
            ['TAZI', 'Amina', 'التازي', 'أمينة', 'F', '1992-11-02', 'BH112233', '+212663000003', 'mutuelle', 'Mohammedia', [
                ['surgical', 'Appendicectomie (2010)', null], ['allergy', 'Aspirine', null],
            ]],
            ['OUAZZANI', 'Rayan', 'الوزاني', 'ريان', 'M', '2017-05-15', null, '+212664000004', 'amo_cnss', 'Casablanca', [
                ['vaccination', 'Calendrier national à jour (5 ans)', null],
            ]],
            ['CHRAIBI', 'Mehdi', 'الشرايبي', 'المهدي', 'M', '1959-01-30', 'B998877', '+212665000005', 'assurance', 'Casablanca', [
                ['medical', 'Dyslipidémie', 'E78'], ['treatment', 'Atorvastatine 20 mg le soir', null],
            ]],
            ['HAJJI', 'Nadia', 'الحاجي', 'نادية', 'F', '1979-09-09', 'BJ445566', '+212666000006', 'none', 'Bouskoura', []],
            ['FASSI FIHRI', 'Karim', 'الفاسي الفهري', 'كريم', 'M', '2001-04-18', 'BK778899', '+212667000007', 'none', 'Casablanca', []],
            ['ZIANI', 'Salma', 'الزياني', 'سلمى', 'F', '1995-12-25', 'BE332211', '+212668000008', 'cnops', 'Casablanca', [
                ['medical', 'Hypothyroïdie', 'E03'], ['treatment', 'Lévothyroxine 50 µg le matin', null],
            ]],
        ];

        $patients = [];
        foreach ($people as [$last, $first, $lastAr, $firstAr, $sex, $birth, $cin, $phone, $coverage, $city, $history]) {
            $p = new Patient([
                'last_name' => $last, 'first_name' => $first, 'last_name_ar' => $lastAr, 'first_name_ar' => $firstAr,
                'sex' => $sex, 'birth_date' => $birth, 'cin' => $cin, 'phone' => $phone, 'city' => $city,
                'coverage_type' => $coverage, 'consent_data_at' => now(), 'consent_reminders_at' => now(),
            ]);
            if ($last === 'OUAZZANI') {
                $p->fill(['guardian_name' => 'Hicham Ouazzani', 'guardian_relation' => 'Père', 'guardian_phone' => '+212664000044']);
            }
            $p->file_number = Sequence::nextFormatted($cabinet->id, 'patient', '', 5);
            $p->save();
            foreach ($history as [$type, $label, $icd]) {
                MedicalHistory::create(['patient_id' => $p->id, 'type' => $type, 'label' => $label, 'icd10' => $icd, 'created_by' => $doctor->id]);
            }
            $patients[] = $p;
        }

        // Past closed consultations for Fatima (curves) and Omar.
        $today = CarbonImmutable::now($tz)->startOfDay();
        foreach ([[180, 152, 92, 78.0, 1.62], [90, 146, 88, 77.0, 1.41], [30, 138, 84, 75.5, 1.28]] as [$daysAgo, $sys, $dia, $weight, $gly]) {
            $start = $today->subDays($daysAgo)->setTime(10, 0)->utc();
            Consultation::create([
                'patient_id' => $patients[0]->id, 'doctor_id' => $doctor->id, 'status' => 'closed',
                'reason' => 'Suivi diabète et tension', 'anamnesis' => 'Bonne observance du traitement.',
                'examination' => 'Examen cardio-pulmonaire normal.', 'diagnosis' => 'Diabète de type 2 et HTA, suivi',
                'icd10_codes' => ['E11', 'I10'], 'plan' => 'Poursuite du traitement, contrôle dans 3 mois.',
                'bp_systolic' => $sys, 'bp_diastolic' => $dia, 'pulse' => 76, 'weight' => $weight, 'height' => 160,
                'bmi' => round($weight / 2.56, 2), 'glycemia' => $gly,
                'started_at' => $start, 'closed_at' => $start->addMinutes(20),
            ]);
        }
        $start = $today->subDays(45)->setTime(16, 0)->utc();
        Consultation::create([
            'patient_id' => $patients[1]->id, 'doctor_id' => $collab->id, 'status' => 'closed',
            'reason' => 'Toux et gêne respiratoire', 'examination' => 'Sibilants diffus, pas de fièvre.',
            'diagnosis' => 'Exacerbation d\'asthme légère', 'icd10_codes' => ['J45'], 'plan' => 'Salbutamol à la demande, revoir si aggravation.',
            'bp_systolic' => 125, 'bp_diastolic' => 80, 'pulse' => 88, 'temperature' => 37.1, 'spo2' => 96,
            'started_at' => $start, 'closed_at' => $start->addMinutes(20),
        ]);

        // Two past no-shows for Karim (alert after the threshold).
        foreach ([60, 20] as $daysAgo) {
            $s = $today->subDays($daysAgo)->setTime(11, 0)->utc();
            Appointment::create([
                'doctor_id' => $doctor->id, 'patient_id' => $patients[6]->id, 'appointment_type_id' => $types['Consultation']->id,
                'starts_at' => $s, 'ends_at' => $s->addMinutes(20), 'status' => 'no_show', 'created_by' => $assistant->id,
            ]);
        }

        // Today's agenda, on the next working day if today is Sunday.
        $day = $today->dayOfWeekIso === 7 ? $today->addDay() : $today;
        $slots = [
            [$doctor, 0, '09:00', 'Contrôle', 'Contrôle tension et glycémie', 'arrived'],
            [$doctor, 1, '09:20', 'Consultation', 'Toux depuis une semaine', 'confirmed'],
            [$doctor, 2, '09:40', 'Consultation', 'Douleurs abdominales', 'planned'],
            [$doctor, 3, '10:00', 'Vaccination', 'Rappel vaccinal', 'planned'],
            [$doctor, 4, '10:15', 'Contrôle', 'Résultats bilan lipidique', 'planned'],
            [$doctor, 6, '11:00', 'Première consultation', 'Bilan de santé', 'planned'],
            [$collab, 5, '09:30', 'Première consultation', 'Fatigue', 'confirmed'],
            [$collab, 7, '10:00', 'Contrôle', 'Suivi thyroïde', 'planned'],
        ];
        foreach ($slots as [$d, $pi, $time, $type, $reason, $status]) {
            [$h, $m] = explode(':', $time);
            $s = $day->setTime((int) $h, (int) $m)->utc();
            Appointment::create([
                'doctor_id' => $d->id, 'patient_id' => $patients[$pi]->id, 'appointment_type_id' => $types[$type]->id,
                'starts_at' => $s, 'ends_at' => $s->addMinutes($types[$type]->duration_minutes),
                'status' => $status, 'reason' => $reason, 'source' => 'phone', 'created_by' => $assistant->id,
                'arrived_at' => $status === 'arrived' ? now() : null,
            ]);
        }

        // Tomorrow, so the offline copy has two days.
        $tomorrow = $day->addDay()->dayOfWeekIso === 7 ? $day->addDays(2) : $day->addDay();
        foreach ([[1, '09:00', 'Contrôle'], [3, '09:30', 'Consultation']] as [$pi, $time, $type]) {
            [$h, $m] = explode(':', $time);
            $s = $tomorrow->setTime((int) $h, (int) $m)->utc();
            Appointment::create([
                'doctor_id' => $doctor->id, 'patient_id' => $patients[$pi]->id, 'appointment_type_id' => $types[$type]->id,
                'starts_at' => $s, 'ends_at' => $s->addMinutes($types[$type]->duration_minutes),
                'status' => 'planned', 'reason' => 'Suivi', 'created_by' => $assistant->id,
            ]);
        }
    }
}
