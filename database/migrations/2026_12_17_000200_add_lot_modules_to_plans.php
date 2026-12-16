<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Lots 2 and 3 (AMO, SMS reminders, detailed statistics) become modules of the
 * plans created in phase 1: the Cabinet and Clinique plans include them.
 */
return new class extends Migration
{
    private const MODULES = ['amo', 'rappels_sms', 'stats_avancees'];

    public function up(): void
    {
        foreach (DB::table('plans')->whereIn('code', ['cabinet', 'clinique'])->get(['id', 'modules']) as $plan) {
            $modules = json_decode((string) $plan->modules, true) ?: [];
            DB::table('plans')->where('id', $plan->id)->update(['modules' => json_encode(array_values(array_unique([...$modules, ...self::MODULES])))]);
        }
    }

    public function down(): void
    {
        foreach (DB::table('plans')->get(['id', 'modules']) as $plan) {
            $modules = json_decode((string) $plan->modules, true) ?: [];
            DB::table('plans')->where('id', $plan->id)->update(['modules' => json_encode(array_values(array_diff($modules, self::MODULES)))]);
        }
    }
};
