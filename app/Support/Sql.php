<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Small SQL differences between PostgreSQL (main target, with row-level security)
 * and MySQL / MariaDB (Hostinger shared hosting, demo and tests only).
 */
class Sql
{
    public static function isPostgres(): bool
    {
        return DB::getDriverName() === 'pgsql';
    }

    public static function isMysql(): bool
    {
        return in_array(DB::getDriverName(), ['mysql', 'mariadb'], true);
    }

    /** Case-insensitive LIKE: ILIKE exists only in PostgreSQL; MySQL's LIKE already ignores case (*_ci collation). */
    public static function ilike(): string
    {
        return self::isPostgres() ? 'ilike' : 'like';
    }

    /** "a b": in MySQL, || means OR, so CONCAT is needed. */
    public static function concatWithSpace(string $a, string $b): string
    {
        return self::isMysql() ? "concat({$a}, ' ', {$b})" : "{$a} || ' ' || {$b}";
    }

    /** Column minus a number of hours. */
    public static function minusHours(string $column, int $hours): string
    {
        return self::isMysql() ? "{$column} - interval {$hours} hour" : "{$column} - interval '{$hours} hours'";
    }

    /**
     * Serialize writers on one resource until the end of the transaction.
     * PostgreSQL: advisory lock on $key. MySQL: lock the row $id of $table.
     */
    public static function lockForTransaction(int $key, string $table, int $id): void
    {
        if (self::isPostgres()) {
            DB::select('select pg_advisory_xact_lock(?)', [$key]);
        } else {
            DB::table($table)->where('id', $id)->lockForUpdate()->first();
        }
    }
}
