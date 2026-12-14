<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Second barrier for tenant isolation (RG-SP-03, section 7.2): PostgreSQL Row Level Security.
 * The application sets `app.cabinet_id` for every web request (see SetCurrentCabinet).
 * When the setting is empty (console, queue, migrations) rows are not filtered;
 * the Eloquent global scope is then the only barrier.
 */
return new class extends Migration
{
    public const TABLES = [
        'patients', 'medical_history', 'appointment_types', 'doctor_schedules', 'agenda_blocks',
        'appointments', 'appointment_status_changes', 'acts', 'consultations', 'consultation_addenda',
        'performed_acts', 'prescriptions', 'prescription_templates', 'document_templates',
        'medical_documents', 'cash_sessions', 'invoices', 'credit_notes', 'payments', 'expenses', 'sequences',
    ];

    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        foreach (self::TABLES as $table) {
            DB::statement("ALTER TABLE {$table} ENABLE ROW LEVEL SECURITY");
            DB::statement("ALTER TABLE {$table} FORCE ROW LEVEL SECURITY");
            DB::statement(<<<SQL
                CREATE POLICY tenant_isolation ON {$table}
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

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        foreach (self::TABLES as $table) {
            DB::statement("DROP POLICY IF EXISTS tenant_isolation ON {$table}");
            DB::statement("ALTER TABLE {$table} NO FORCE ROW LEVEL SECURITY");
            DB::statement("ALTER TABLE {$table} DISABLE ROW LEVEL SECURITY");
        }
    }
};
