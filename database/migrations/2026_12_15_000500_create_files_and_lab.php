<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Section 4.10: scanned documents and images, lab test catalog, lab results and targets. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('patient_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('consultation_id')->nullable()->constrained()->nullOnDelete();
            $table->string('category', 20); // biologie, imagerie, compte_rendu, courrier, autre (DO-02)
            $table->string('title');
            $table->date('document_date');
            $table->string('original_name');
            $table->string('mime', 100);
            $table->unsignedInteger('size'); // bytes, before encryption
            $table->string('path');          // encrypted content on the private disk (RG-DO-02)
            $table->string('sha256', 64);
            $table->string('scan_status', 12)->default('not_scanned'); // clean, not_scanned
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['cabinet_id', 'patient_id', 'document_date']);
        });

        // RG-DO-03: global catalog (cabinet_id null) plus each cabinet's own tests.
        Schema::create('lab_tests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('code', 20);
            $table->string('name');
            $table->string('name_ar')->nullable();
            $table->string('unit', 20);            // reference unit, used by the curves
            $table->json('alt_units')->nullable(); // [{unit, factor}] value_in_unit * factor = value in reference unit
            $table->unsignedTinyInteger('decimals')->default(2);
            $table->json('ranges')->nullable();    // [{sex: null|M|F, min_age, max_age, low, high}]
            $table->boolean('key')->default(false); // shown in the patient summary (DO-07)
            $table->unsignedSmallInteger('position')->default(100);
            $table->boolean('active')->default(true);
            $table->timestamps();
            $table->unique(['cabinet_id', 'code']);
        });

        Schema::create('lab_results', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('lab_test_id')->constrained();
            $table->foreignId('patient_file_id')->nullable()->constrained()->nullOnDelete();
            $table->date('sampled_on');
            $table->decimal('value', 12, 4);       // as entered
            $table->string('unit', 20);            // as entered
            $table->decimal('value_ref', 12, 4);   // converted to the test's reference unit
            $table->json('history')->nullable();   // previous values (RG-DO-04)
            $table->foreignId('entered_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['cabinet_id', 'patient_id', 'lab_test_id', 'sampled_on']);
        });

        // DO-06: the doctor's objective for this patient.
        Schema::create('patient_lab_targets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('lab_test_id')->constrained()->cascadeOnDelete();
            $table->decimal('low', 12, 4)->nullable();
            $table->decimal('high', 12, 4)->nullable();
            $table->foreignId('set_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['patient_id', 'lab_test_id']);
        });

        $this->seedCatalog();

        if (DB::getDriverName() === 'pgsql') {
            $check = "nullif(current_setting('app.cabinet_id', true), '') IS NULL OR cabinet_id = nullif(current_setting('app.cabinet_id', true), '')::bigint";
            foreach (['patient_files', 'lab_results', 'patient_lab_targets'] as $t) {
                DB::statement("ALTER TABLE {$t} ENABLE ROW LEVEL SECURITY");
                DB::statement("ALTER TABLE {$t} FORCE ROW LEVEL SECURITY");
                DB::statement("CREATE POLICY tenant_isolation ON {$t} USING ({$check}) WITH CHECK ({$check})");
            }
            // Shared rows (cabinet_id null) are readable by everyone, writable by nobody from a cabinet.
            DB::statement('ALTER TABLE lab_tests ENABLE ROW LEVEL SECURITY');
            DB::statement('ALTER TABLE lab_tests FORCE ROW LEVEL SECURITY');
            DB::statement("CREATE POLICY tenant_isolation ON lab_tests USING (cabinet_id IS NULL OR {$check}) WITH CHECK ({$check})");
        }
    }

    /** DO-05 key tests. Reference values are usual adult values, to be checked by the doctor. */
    private function seedCatalog(): void
    {
        $gl = fn (float $factor) => json_encode([['unit' => 'mmol/L', 'factor' => $factor]]);
        $r = fn (array ...$ranges) => json_encode($ranges);
        $rows = [
            ['GAJ', 'Glycémie à jeun', 'سكر الدم على الريق', 'g/L', $gl(0.18), 2, $r(['sex' => null, 'low' => 0.70, 'high' => 1.10])],
            ['HBA1C', 'HbA1c', 'الهيموغلوبين السكري', '%', null, 1, $r(['sex' => null, 'low' => 4.0, 'high' => 6.0])],
            ['CREAT', 'Créatinine', 'الكرياتينين', 'mg/L', json_encode([['unit' => 'µmol/L', 'factor' => 0.1131]]), 1, $r(['sex' => 'M', 'low' => 7, 'high' => 13], ['sex' => 'F', 'low' => 5, 'high' => 11])],
            ['CT', 'Cholestérol total', 'الكوليسترول الكلي', 'g/L', $gl(0.3867), 2, $r(['sex' => null, 'low' => null, 'high' => 2.00])],
            ['LDL', 'LDL-cholestérol', 'الكوليسترول الضار', 'g/L', $gl(0.3867), 2, $r(['sex' => null, 'low' => null, 'high' => 1.60])],
            ['HDL', 'HDL-cholestérol', 'الكوليسترول النافع', 'g/L', $gl(0.3867), 2, $r(['sex' => 'M', 'low' => 0.40, 'high' => null], ['sex' => 'F', 'low' => 0.50, 'high' => null])],
            ['TG', 'Triglycérides', 'الدهون الثلاثية', 'g/L', $gl(0.8857), 2, $r(['sex' => null, 'low' => null, 'high' => 1.50])],
            ['TSH', 'TSH', 'الهرمون المنبه للغدة الدرقية', 'mUI/L', null, 2, $r(['sex' => null, 'low' => 0.4, 'high' => 4.0])],
            ['HB', 'Hémoglobine', 'الهيموغلوبين', 'g/dL', json_encode([['unit' => 'g/L', 'factor' => 0.1]]), 1, $r(['sex' => 'M', 'low' => 13, 'high' => 17], ['sex' => 'F', 'low' => 12, 'high' => 16])],
            ['INR', 'INR', 'INR', 'INR', null, 1, $r(['sex' => null, 'low' => 0.8, 'high' => 1.2])],
        ];
        foreach ($rows as $i => [$code, $name, $nameAr, $unit, $alt, $decimals, $ranges]) {
            DB::table('lab_tests')->insert([
                'cabinet_id' => null, 'code' => $code, 'name' => $name, 'name_ar' => $nameAr, 'unit' => $unit,
                'alt_units' => $alt, 'decimals' => $decimals, 'ranges' => $ranges, 'key' => true, 'position' => ($i + 1) * 10,
                'active' => true, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('patient_lab_targets');
        Schema::dropIfExists('lab_results');
        Schema::dropIfExists('lab_tests');
        Schema::dropIfExists('patient_files');
    }
};
