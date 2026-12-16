<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Petites différences SQL entre PostgreSQL (cible principale) et MySQL (hébergement mutualisé).
 */
class Sql
{
    /** Opérateur LIKE insensible à la casse : ILIKE n'existe qu'en PostgreSQL. En MySQL, LIKE l'est déjà (collation *_ci). */
    public static function ilike(): string
    {
        return DB::getDriverName() === 'pgsql' ? 'ilike' : 'like';
    }

    /** Concaténation « a b » : en MySQL, || veut dire OU, il faut CONCAT. */
    public static function concatWithSpace(string $a, string $b): string
    {
        return DB::getDriverName() === 'mysql' || DB::getDriverName() === 'mariadb'
            ? "concat({$a}, ' ', {$b})"
            : "{$a} || ' ' || {$b}";
    }
}
