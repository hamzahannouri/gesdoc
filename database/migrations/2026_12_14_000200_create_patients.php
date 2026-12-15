<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('patients', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->string('file_number'); // RG-DP-01 e.g. 2026-00125
            $table->string('last_name');
            $table->string('first_name');
            $table->string('last_name_ar')->nullable();
            $table->string('first_name_ar')->nullable();
            $table->string('sex', 1); // M, F
            $table->date('birth_date')->nullable();
            $table->string('cin')->nullable();
            $table->string('passport')->nullable();
            $table->string('phone')->nullable(); // E.164 (+212...)
            $table->string('email')->nullable();
            $table->string('address')->nullable();
            $table->string('city')->nullable();
            $table->string('profession')->nullable();
            $table->string('emergency_contact_name')->nullable();
            $table->string('emergency_contact_phone')->nullable();
            $table->string('guardian_name')->nullable();
            $table->string('guardian_relation')->nullable();
            $table->string('guardian_phone')->nullable();
            $table->string('coverage_type')->default('none'); // amo_cnss, cnops, mutuelle, assurance, none
            $table->string('coverage_organism')->nullable();
            $table->string('coverage_number')->nullable();
            $table->timestamp('consent_data_at')->nullable();
            $table->timestamp('consent_reminders_at')->nullable();
            $table->text('admin_notes')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->unsignedInteger('site_id')->nullable(); // multi-site prepared (8.3)
            $table->timestamps();
            $table->unique(['cabinet_id', 'file_number']);
            $table->index(['cabinet_id', 'last_name', 'first_name']);
            $table->index(['cabinet_id', 'phone']);
            $table->index(['cabinet_id', 'cin']);
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("CREATE INDEX patients_name_trgm ON patients USING gin ((lower(last_name || ' ' || first_name)) gin_trgm_ops)");
        }

        Schema::create('medical_history', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->string('type'); // medical, surgical, family, allergy, treatment, vaccination, risk
            $table->text('label'); // encrypted
            $table->string('icd10')->nullable();
            $table->date('date')->nullable();
            $table->text('note')->nullable(); // encrypted
            $table->boolean('active')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['patient_id', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('medical_history');
        Schema::dropIfExists('patients');
    }
};
