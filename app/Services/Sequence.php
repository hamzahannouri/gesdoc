<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/**
 * Gap-free numbering per cabinet and per year (RG-DP-01, RG-FA-01, RG-CE-01).
 * Must be called inside the transaction that creates the numbered record,
 * so a rollback also gives the number back.
 */
class Sequence
{
    public static function next(int $cabinetId, string $key, ?int $year = null): int
    {
        $year ??= (int) now('Africa/Casablanca')->format('Y');

        DB::table('sequences')->insertOrIgnore([
            'cabinet_id' => $cabinetId, 'key' => $key, 'year' => $year, 'value' => 0,
        ]);

        $row = DB::table('sequences')
            ->where(['cabinet_id' => $cabinetId, 'key' => $key, 'year' => $year])
            ->lockForUpdate()
            ->first();

        $value = $row->value + 1;
        DB::table('sequences')->where('id', $row->id)->update(['value' => $value]);

        return $value;
    }

    public static function format(string $prefix, int $value, ?int $year = null, int $pad = 6): string
    {
        $year ??= (int) now('Africa/Casablanca')->format('Y');

        return ($prefix !== '' ? $prefix.'-' : '').$year.'-'.str_pad((string) $value, $pad, '0', STR_PAD_LEFT);
    }

    public static function nextFormatted(int $cabinetId, string $key, string $prefix, int $pad = 6): string
    {
        $year = (int) now('Africa/Casablanca')->format('Y');

        return self::format($prefix, self::next($cabinetId, $key, $year), $year, $pad);
    }
}
