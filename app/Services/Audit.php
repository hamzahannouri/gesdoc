<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Support\CurrentCabinet;
use App\Support\Sql;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * EX-SEC-05: append-only audit log with a chained hash (each entry hashes the previous one),
 * so a deleted or edited row breaks the chain. Never stores clinical content.
 */
class Audit
{
    /** @param array<string,mixed> $meta */
    public static function log(string $action, ?Model $subject = null, array $meta = [], ?int $cabinetId = null): void
    {
        $cabinetId ??= app(CurrentCabinet::class)->id();
        $request = app()->runningInConsole() ? null : request();

        DB::transaction(function () use ($action, $subject, $meta, $cabinetId, $request) {
            // Serialize writers so the chain has no forks. MySQL has no transaction-level
            // advisory lock: the last entry is locked instead, which blocks the next writer.
            if (Sql::isPostgres()) {
                DB::statement('select pg_advisory_xact_lock(424242)');
                $prev = AuditLog::query()->orderByDesc('id')->value('hash');
            } else {
                $prev = AuditLog::query()->orderByDesc('id')->lockForUpdate()->value('hash');
            }
            $entry = [
                'cabinet_id' => $cabinetId,
                'user_id' => Auth::id(),
                'action' => $action,
                'subject_type' => $subject ? class_basename($subject) : null,
                'subject_id' => $subject?->getKey(),
                'ip_address' => $request?->ip(),
                'user_agent' => $request ? substr((string) $request->userAgent(), 0, 255) : null,
                'meta' => $meta ?: null,
                'prev_hash' => $prev,
                'created_at' => now()->startOfSecond(),
            ];
            $entry['hash'] = hash('sha256', json_encode([
                $entry['cabinet_id'], $entry['user_id'], $entry['action'], $entry['subject_type'],
                $entry['subject_id'], $entry['meta'], $entry['prev_hash'], $entry['created_at']->toIso8601String(),
            ]));
            AuditLog::query()->insert([...$entry, 'meta' => $entry['meta'] ? json_encode($entry['meta']) : null]);
        });
    }

    /**
     * Checks the whole chain. Returns the id of the first broken entry, or null.
     */
    public static function verifyChain(): ?int
    {
        $prev = null;
        foreach (AuditLog::query()->orderBy('id')->cursor() as $log) {
            $expected = hash('sha256', json_encode([
                $log->cabinet_id, $log->user_id, $log->action, $log->subject_type,
                $log->subject_id, $log->meta, $log->prev_hash, $log->created_at->toIso8601String(),
            ]));
            if ($log->prev_hash !== $prev || $log->hash !== $expected) {
                return $log->id;
            }
            $prev = $log->hash;
        }

        return null;
    }
}
