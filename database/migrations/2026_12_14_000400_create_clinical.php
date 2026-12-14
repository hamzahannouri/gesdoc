<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('acts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->string('code');
            $table->string('label');
            $table->string('kind')->default('consultation'); // consultation, technique, vaccination, chirurgie, produit
            $table->string('key_letter')->nullable(); // cotation (C, K, ...)
            $table->unsignedInteger('price_cents');
            $table->unsignedInteger('min_price_cents')->nullable();
            $table->unsignedInteger('max_price_cents')->nullable();
            $table->boolean('active')->default(true);
            $table->timestamps();
            $table->unique(['cabinet_id', 'code']);
        });

        Schema::create('consultations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->constrained('users');
            $table->foreignId('appointment_id')->nullable()->constrained()->nullOnDelete();
            $table->string('status')->default('open'); // open, closed
            $table->text('reason')->nullable();      // encrypted
            $table->text('anamnesis')->nullable();   // encrypted
            $table->text('examination')->nullable(); // encrypted
            $table->text('diagnosis')->nullable();   // encrypted
            $table->json('icd10_codes')->nullable();
            $table->text('plan')->nullable();        // conduite à tenir, encrypted
            // Vitals (CO-02)
            $table->unsignedSmallInteger('bp_systolic')->nullable();
            $table->unsignedSmallInteger('bp_diastolic')->nullable();
            $table->unsignedSmallInteger('pulse')->nullable();
            $table->decimal('temperature', 4, 1)->nullable();
            $table->decimal('weight', 5, 2)->nullable();
            $table->decimal('height', 5, 1)->nullable();
            $table->decimal('bmi', 5, 2)->nullable();
            $table->unsignedSmallInteger('spo2')->nullable();
            $table->decimal('glycemia', 4, 2)->nullable(); // g/L
            $table->timestamp('started_at');
            $table->timestamp('closed_at')->nullable();
            $table->boolean('free_of_charge_alert')->default(false); // RG-CO-03
            $table->timestamps();
            $table->index(['cabinet_id', 'patient_id', 'started_at']);
        });

        Schema::create('consultation_addenda', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('consultation_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained();
            $table->text('body'); // encrypted
            $table->timestamps();
        });

        // Acts performed during a consultation (CO-04, CO-09), billed at reception.
        Schema::create('performed_acts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('consultation_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->constrained('users');
            $table->foreignId('act_id')->nullable()->constrained()->nullOnDelete();
            $table->string('code');
            $table->string('label');
            $table->string('kind');
            $table->unsignedSmallInteger('quantity')->default(1);
            $table->unsignedInteger('unit_price_cents');
            $table->json('details')->nullable(); // product, batch, expiry, site, result, report
            $table->date('next_booster_on')->nullable(); // vaccination (RG-CO-06)
            $table->foreignId('invoice_id')->nullable(); // set once billed
            $table->timestamp('cancelled_at')->nullable();
            $table->string('cancel_reason')->nullable();
            $table->timestamp('performed_at');
            $table->timestamps();
            $table->index(['cabinet_id', 'invoice_id']);
        });

        Schema::create('medications', function (Blueprint $table) {
            $table->id(); // global reference (no cabinet_id)
            $table->string('name');
            $table->string('dci')->nullable();
            $table->string('dosage')->nullable();
            $table->string('form')->nullable();
            $table->string('presentation')->nullable();
            $table->unsignedInteger('ppv_cents')->nullable();
            $table->string('source')->nullable();
            $table->timestamps();
            $table->index('name');
        });

        Schema::create('exam_catalog', function (Blueprint $table) {
            $table->id(); // global reference
            $table->string('type'); // biologie, imagerie
            $table->string('code')->nullable();
            $table->string('label');
            $table->string('label_ar')->nullable();
            $table->timestamps();
        });

        Schema::create('prescriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->constrained('users');
            $table->foreignId('consultation_id')->nullable()->constrained()->nullOnDelete();
            $table->string('number')->nullable(); // assigned when issued
            $table->string('type')->default('medicaments'); // medicaments, biologie, imagerie
            $table->string('language', 2)->default('fr');
            $table->string('status')->default('draft'); // draft, issued, cancelled
            $table->text('notes')->nullable();
            $table->foreignId('replaces_id')->nullable()->constrained('prescriptions')->nullOnDelete();
            $table->timestamp('issued_at')->nullable();
            $table->longText('snapshot_html')->nullable(); // frozen copy (RG-CE-01)
            $table->timestamps();
            $table->index(['cabinet_id', 'patient_id']);
        });

        Schema::create('prescription_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('prescription_id')->constrained()->cascadeOnDelete();
            $table->foreignId('medication_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('exam_id')->nullable()->constrained('exam_catalog')->nullOnDelete();
            $table->string('label');
            $table->string('dose')->nullable();       // "1 comprimé"
            $table->string('frequency')->nullable();  // "3 fois par jour"
            $table->string('moment')->nullable();     // "après les repas"
            $table->string('duration')->nullable();   // "7 jours"
            $table->string('route')->nullable();      // "orale"
            $table->string('instructions')->nullable();
            $table->unsignedSmallInteger('position')->default(0);
        });

        Schema::create('prescription_templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->nullable()->constrained('users')->cascadeOnDelete();
            $table->string('name');
            $table->string('type')->default('medicaments');
            $table->json('lines');
            $table->timestamps();
        });

        Schema::create('document_templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->string('type'); // certificat, lettre, compte_rendu
            $table->string('code');
            $table->string('name');
            $table->string('language', 2)->default('fr');
            $table->text('body'); // with {{variables}}
            $table->boolean('requires_rest_days')->default(false);
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('medical_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->constrained('users');
            $table->foreignId('consultation_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('document_template_id')->nullable()->constrained()->nullOnDelete();
            $table->string('type');
            $table->string('number');
            $table->string('title');
            $table->string('language', 2)->default('fr');
            $table->text('body'); // encrypted, frozen text
            $table->date('rest_starts_on')->nullable();
            $table->unsignedSmallInteger('rest_days')->nullable();
            $table->string('recipient')->nullable();
            $table->timestamp('issued_at');
            $table->timestamps();
            $table->index(['cabinet_id', 'patient_id']);
        });
    }

    public function down(): void
    {
        foreach (['medical_documents', 'document_templates', 'prescription_templates', 'prescription_lines', 'prescriptions', 'exam_catalog', 'medications', 'performed_acts', 'consultation_addenda', 'consultations', 'acts'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
