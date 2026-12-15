<?php

namespace Database\Seeders;

use App\Models\Exam;
use App\Models\Medication;
use Illuminate\Database\Seeder;

/**
 * Shared reference lists (no cabinet). A short demo list only: the full Moroccan
 * medication list (DMP / ANAM) is to be imported before going live (see DECISIONS.md).
 */
class ReferenceSeeder extends Seeder
{
    public function run(): void
    {
        $medications = [
            ['Doliprane', 'Paracétamol', '1 g', 'comprimé', 'boîte de 8'],
            ['Doliprane', 'Paracétamol', '500 mg', 'comprimé', 'boîte de 16'],
            ['Dafalgan', 'Paracétamol', '1 g', 'comprimé effervescent', 'boîte de 8'],
            ['Augmentin', 'Amoxicilline + acide clavulanique', '1 g', 'comprimé', 'boîte de 12'],
            ['Clamoxyl', 'Amoxicilline', '1 g', 'comprimé', 'boîte de 12'],
            ['Amoxil', 'Amoxicilline', '250 mg/5 ml', 'suspension buvable', 'flacon 60 ml'],
            ['Azithromycine', 'Azithromycine', '500 mg', 'comprimé', 'boîte de 3'],
            ['Brufen', 'Ibuprofène', '400 mg', 'comprimé', 'boîte de 20'],
            ['Voltarène', 'Diclofénac', '50 mg', 'comprimé', 'boîte de 20'],
            ['Spasfon', 'Phloroglucinol', '80 mg', 'comprimé', 'boîte de 30'],
            ['Mopral', 'Oméprazole', '20 mg', 'gélule', 'boîte de 14'],
            ['Inexium', 'Ésoméprazole', '40 mg', 'comprimé', 'boîte de 14'],
            ['Glucophage', 'Metformine', '850 mg', 'comprimé', 'boîte de 30'],
            ['Amlor', 'Amlodipine', '5 mg', 'gélule', 'boîte de 30'],
            ['Coversyl', 'Périndopril', '5 mg', 'comprimé', 'boîte de 30'],
            ['Tahor', 'Atorvastatine', '20 mg', 'comprimé', 'boîte de 30'],
            ['Kardégic', 'Acide acétylsalicylique', '75 mg', 'sachet', 'boîte de 30'],
            ['Ventoline', 'Salbutamol', '100 µg/dose', 'aérosol', '1 flacon'],
            ['Aerius', 'Desloratadine', '5 mg', 'comprimé', 'boîte de 15'],
            ['Zyrtec', 'Cétirizine', '10 mg', 'comprimé', 'boîte de 15'],
            ['Smecta', 'Diosmectite', '3 g', 'sachet', 'boîte de 30'],
            ['Vogalène', 'Métopimazine', '15 mg', 'gélule', 'boîte de 20'],
            ['Levothyrox', 'Lévothyroxine', '50 µg', 'comprimé', 'boîte de 30'],
            ['Physiomer', 'Eau de mer', '', 'solution nasale', 'flacon'],
            ['Toplexil', 'Oxomémazine', '', 'sirop', 'flacon 150 ml'],
        ];
        foreach ($medications as [$name, $dci, $dosage, $form, $presentation]) {
            Medication::create(compact('name', 'dci', 'dosage', 'form', 'presentation') + ['source' => 'démo']);
        }

        $exams = [
            ['biologie', 'NFS', 'Numération formule sanguine', 'تعداد الدم الكامل'],
            ['biologie', 'GAJ', 'Glycémie à jeun', 'نسبة السكر في الدم على الريق'],
            ['biologie', 'HBA1C', 'Hémoglobine glyquée (HbA1c)', 'الهيموغلوبين السكري'],
            ['biologie', 'CREA', 'Créatininémie', 'الكرياتينين'],
            ['biologie', 'BILIP', 'Bilan lipidique', 'تحليل الدهنيات'],
            ['biologie', 'TSH', 'TSH', 'TSH'],
            ['biologie', 'CRP', 'Protéine C réactive (CRP)', 'البروتين المتفاعل C'],
            ['biologie', 'ECBU', 'ECBU', 'فحص البول'],
            ['biologie', 'TRANS', 'Transaminases (ASAT, ALAT)', 'إنزيمات الكبد'],
            ['biologie', 'FER', 'Ferritinémie', 'مخزون الحديد'],
            ['imagerie', 'RXTH', 'Radiographie du thorax (face)', 'أشعة الصدر'],
            ['imagerie', 'ECHOAB', 'Échographie abdominale', 'فحص البطن بالصدى'],
            ['imagerie', 'ECHOPEL', 'Échographie pelvienne', 'فحص الحوض بالصدى'],
            ['imagerie', 'ECG', 'Électrocardiogramme', 'تخطيط القلب'],
            ['imagerie', 'RXGEN', 'Radiographie du genou', 'أشعة الركبة'],
        ];
        foreach ($exams as [$type, $code, $label, $labelAr]) {
            Exam::create(['type' => $type, 'code' => $code, 'label' => $label, 'label_ar' => $labelAr]);
        }
    }
}
