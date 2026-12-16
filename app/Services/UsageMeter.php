<?php

namespace App\Services;

use App\Models\Cabinet;
use App\Models\CabinetUsage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/**
 * Measures the volume of each cabinet's data: bytes in the database, bytes of files,
 * and a few counts. Only aggregates leave the database: no row, no name, no content.
 * Used by the platform admin to plan hosting capacity.
 */
class UsageMeter
{
    /** Tenant tables (same list as the RLS migration). */
    public const TABLES = [
        'patients', 'medical_history', 'appointment_types', 'doctor_schedules', 'agenda_blocks',
        'appointments', 'appointment_status_changes', 'acts', 'consultations', 'consultation_addenda',
        'performed_acts', 'prescriptions', 'prescription_templates', 'document_templates',
        'medical_documents', 'cash_sessions', 'invoices', 'credit_notes', 'payments', 'expenses', 'sequences',
    ];

    /** @return list<CabinetUsage> */
    public function measureAll(): array
    {
        return array_values(Cabinet::query()->orderBy('id')->get()->map(fn (Cabinet $c) => $this->measure($c))->all());
    }

    public function measure(Cabinet $cabinet): CabinetUsage
    {
        return $this->withoutTenantFilter(function () use ($cabinet) {
            $dbBytes = 0;
            $counts = array_fill_keys([...self::TABLES, 'audit_logs'], 0);
            foreach ([...self::TABLES, 'audit_logs'] as $table) {
                $row = DB::selectOne(
                    DB::getDriverName() === 'pgsql'
                        ? "select count(*) as n, coalesce(sum(pg_column_size(t.*)), 0) as bytes from {$table} t where cabinet_id = ?"
                        // MySQL: rows of the cabinet × average row size of the table (an estimate).
                        : "select count(*) as n, count(*) * coalesce((select avg_row_length from information_schema.tables where table_schema = database() and table_name = '{$table}'), 0) as bytes from {$table} where cabinet_id = ?",
                    [$cabinet->id],
                );
                $counts[$table] = (int) $row->n;
                $dbBytes += (int) $row->bytes;
            }

            return CabinetUsage::create([
                'cabinet_id' => $cabinet->id,
                'db_bytes' => $dbBytes,
                'file_bytes' => $this->fileBytes($cabinet),
                'patients_count' => $counts['patients'],
                'consultations_count' => $counts['consultations'],
                'documents_count' => $counts['prescriptions'] + $counts['medical_documents'],
                'active_users_count' => $cabinet->memberships()->where('is_active', true)->count(),
                'measured_at' => now(),
            ]);
        });
    }

    private function fileBytes(Cabinet $cabinet): int
    {
        $bytes = 0;
        foreach ([storage_path("app/private/cabinets/{$cabinet->id}"), storage_path("app/public/cabinets/{$cabinet->id}")] as $dir) {
            if (File::isDirectory($dir)) {
                foreach (File::allFiles($dir) as $file) {
                    $bytes += $file->getSize();
                }
            }
        }

        return $bytes;
    }

    /**
     * Platform requests run with RLS locked on a non-existent cabinet. The aggregate
     * queries above need every row of one cabinet, so the filter is lifted for them only.
     */
    private function withoutTenantFilter(callable $callback): mixed
    {
        if (DB::getDriverName() !== 'pgsql') {
            return $callback();
        }
        $previous = (string) DB::selectOne("select coalesce(current_setting('app.cabinet_id', true), '') as v")->v;
        DB::statement("select set_config('app.cabinet_id', '', false)");

        try {
            return $callback();
        } finally {
            DB::statement("select set_config('app.cabinet_id', ?, false)", [$previous]);
        }
    }
}
