<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('appointment_types', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->unsignedSmallInteger('duration_minutes');
            $table->string('color', 9)->default('#2563eb');
            $table->boolean('active')->default(true);
            $table->unsignedSmallInteger('position')->default(0);
            $table->timestamps();
        });

        // Weekly working hours of a doctor. Several rows per weekday allow breaks.
        Schema::create('doctor_schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedTinyInteger('weekday'); // 1 = Monday ... 7 = Sunday (ISO)
            $table->time('starts_at');
            $table->time('ends_at');
            $table->timestamps();
            $table->index(['cabinet_id', 'doctor_id', 'weekday']);
        });

        // Blocked periods: leave, home visits, meetings, on-call, public holidays (AG-03, AG-05).
        Schema::create('agenda_blocks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->nullable()->constrained('users')->cascadeOnDelete(); // null = whole cabinet (holiday)
            $table->string('kind'); // conge, visite, reunion, garde, ferie, autre
            $table->string('label')->nullable();
            $table->timestamp('starts_at');
            $table->timestamp('ends_at');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['cabinet_id', 'starts_at']);
        });

        Schema::create('appointments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->constrained('users');
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('appointment_type_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('starts_at'); // UTC (RG-AG-06)
            $table->timestamp('ends_at');
            $table->string('status')->default('planned'); // planned, confirmed, arrived, in_consultation, done, cancelled, no_show
            $table->string('source')->default('reception'); // reception, phone, walk_in, follow_up, online
            $table->string('reason')->nullable();
            $table->text('notes')->nullable();
            $table->boolean('forced_overbooking')->default(false);
            $table->boolean('is_urgent')->default(false);
            $table->timestamp('arrived_at')->nullable();
            $table->timestamp('called_at')->nullable();
            $table->timestamp('left_at')->nullable();
            $table->string('cancel_reason')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['cabinet_id', 'starts_at']);
            $table->index(['cabinet_id', 'doctor_id', 'starts_at']);
            $table->index(['patient_id', 'status']);
        });

        Schema::create('appointment_status_changes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('appointment_id')->constrained()->cascadeOnDelete();
            $table->string('from_status')->nullable();
            $table->string('to_status');
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('appointment_status_changes');
        Schema::dropIfExists('appointments');
        Schema::dropIfExists('agenda_blocks');
        Schema::dropIfExists('doctor_schedules');
        Schema::dropIfExists('appointment_types');
    }
};
