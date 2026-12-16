<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Section 4.14: patient portal (public page, online booking, moving or cancelling). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cabinets', function (Blueprint $table) {
            $table->string('slug', 60)->nullable()->unique(); // address of the public page: /c/{slug}
        });
        Schema::table('appointment_types', function (Blueprint $table) {
            $table->boolean('online')->default(false); // bookable from the portal
        });
        Schema::table('appointments', function (Blueprint $table) {
            $table->timestamp('moved_at')->nullable(); // last move by the patient (PP-02)
        });

        // A reminder belongs to one date of the appointment: once the appointment moves,
        // whoever moves it, the reminders go out again for the new date.
        Schema::table('reminder_messages', function (Blueprint $table) {
            $table->timestamp('appointment_starts_at')->nullable();
        });
        DB::statement(in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)
            ? 'update reminder_messages join appointments on appointments.id = reminder_messages.appointment_id set reminder_messages.appointment_starts_at = appointments.starts_at'
            : 'update reminder_messages set appointment_starts_at = appointments.starts_at from appointments where appointments.id = reminder_messages.appointment_id');
        // New index first: MySQL needs an index starting with appointment_id for the foreign key.
        Schema::table('reminder_messages', function (Blueprint $table) {
            $table->unique(['appointment_id', 'kind', 'appointment_starts_at'], 'reminder_messages_once_per_date');
        });
        Schema::table('reminder_messages', function (Blueprint $table) {
            $table->dropUnique(['appointment_id', 'kind']);
        });
    }

    public function down(): void
    {
        Schema::table('reminder_messages', function (Blueprint $table) {
            $table->unique(['appointment_id', 'kind']);
        });
        Schema::table('reminder_messages', function (Blueprint $table) {
            $table->dropUnique('reminder_messages_once_per_date');
            $table->dropColumn('appointment_starts_at');
        });
        Schema::table('appointments', fn (Blueprint $table) => $table->dropColumn('moved_at'));
        Schema::table('appointment_types', fn (Blueprint $table) => $table->dropColumn('online'));
        Schema::table('cabinets', fn (Blueprint $table) => $table->dropColumn('slug'));
    }
};
