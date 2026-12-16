<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Section 4.9: appointment reminders (SMS, WhatsApp, e-mail), follow-up reminders, SMS credits. */
return new class extends Migration
{
    private const TENANT_TABLES = ['reminder_messages', 'follow_up_reminders', 'sms_credit_movements'];

    public function up(): void
    {
        Schema::table('patients', function (Blueprint $table) {
            $table->string('reminder_channel', 10)->default('sms'); // sms, whatsapp, email
            $table->string('preferred_language', 2)->default('fr');  // fr, ar
        });

        Schema::table('cabinets', function (Blueprint $table) {
            $table->integer('sms_credits')->default(0); // RG-RA-04
        });

        // RA-02: short random token for the confirm / cancel link of the reminder.
        Schema::table('appointments', function (Blueprint $table) {
            $table->string('reminder_token', 20)->nullable()->unique();
            $table->timestamp('patient_answered_at')->nullable();
        });

        Schema::create('follow_up_reminders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->date('due_on');
            $table->string('subject'); // internal only, never sent (RG-RA-02)
            $table->string('status')->default('pending'); // pending, sent, booked, cancelled
            $table->timestamp('sent_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['cabinet_id', 'status', 'due_on']);
        });

        Schema::create('reminder_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('appointment_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('follow_up_reminder_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('kind', 20);    // day_before, two_hours, follow_up
            $table->string('channel', 10); // sms, whatsapp, email
            $table->string('recipient');
            $table->text('body');
            $table->string('status', 12)->default('queued'); // queued, sent, delivered, failed
            $table->string('provider')->nullable();
            $table->string('provider_id')->nullable();
            $table->string('error')->nullable();
            $table->unsignedSmallInteger('credits')->default(0);
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamps();
            $table->unique(['appointment_id', 'kind']);
            $table->index(['cabinet_id', 'created_at']);
        });

        Schema::create('sms_credit_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->integer('amount'); // + top-up, - SMS sent
            $table->integer('balance_after');
            $table->string('reason');
            $table->foreignId('reminder_message_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
        });

        if (DB::getDriverName() === 'pgsql') {
            foreach (self::TENANT_TABLES as $t) {
                DB::statement("ALTER TABLE {$t} ENABLE ROW LEVEL SECURITY");
                DB::statement("ALTER TABLE {$t} FORCE ROW LEVEL SECURITY");
                DB::statement(<<<SQL
                    CREATE POLICY tenant_isolation ON {$t}
                    USING (
                        nullif(current_setting('app.cabinet_id', true), '') IS NULL
                        OR cabinet_id = nullif(current_setting('app.cabinet_id', true), '')::bigint
                    )
                    WITH CHECK (
                        nullif(current_setting('app.cabinet_id', true), '') IS NULL
                        OR cabinet_id = nullif(current_setting('app.cabinet_id', true), '')::bigint
                    )
                SQL);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('sms_credit_movements');
        Schema::dropIfExists('reminder_messages');
        Schema::dropIfExists('follow_up_reminders');
        Schema::table('appointments', fn (Blueprint $t) => $t->dropColumn(['reminder_token', 'patient_answered_at']));
        Schema::table('cabinets', fn (Blueprint $t) => $t->dropColumn('sms_credits'));
        Schema::table('patients', fn (Blueprint $t) => $t->dropColumn(['reminder_channel', 'preferred_language']));
    }
};
