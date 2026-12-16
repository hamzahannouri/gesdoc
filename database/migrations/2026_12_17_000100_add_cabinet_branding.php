<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Phase 2: per-cabinet branding. Each cabinet gets a public login address
 * (/c/{slug}) showing its logo, background image and accent colour.
 * Branding is not personal data: it is shown before sign-in.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cabinets', function (Blueprint $table) {
            $table->string('slug', 60)->nullable()->unique()->after('name');
            $table->string('login_background_path')->nullable()->after('logo_path');
            $table->string('brand_color', 7)->nullable()->after('login_background_path');
        });

        $taken = [];
        foreach (DB::table('cabinets')->orderBy('id')->get(['id', 'name']) as $cabinet) {
            $base = Str::slug($cabinet->name) ?: 'cabinet';
            $base = Str::limit($base, 50, '');
            $slug = $base;
            for ($i = 2; in_array($slug, $taken, true); $i++) {
                $slug = $base.'-'.$i;
            }
            $taken[] = $slug;
            DB::table('cabinets')->where('id', $cabinet->id)->update(['slug' => $slug]);
        }
    }

    public function down(): void
    {
        Schema::table('cabinets', function (Blueprint $table) {
            $table->dropUnique(['slug']);
            $table->dropColumn(['slug', 'login_background_path', 'brand_color']);
        });
    }
};
