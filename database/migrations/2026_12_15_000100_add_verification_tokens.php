<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** OR-07: a printed prescription or certificate carries a QR code that leads to a public check page. */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['prescriptions', 'medical_documents'] as $table) {
            Schema::table($table, function (Blueprint $t) {
                $t->string('verify_token', 40)->nullable()->unique();
            });
        }
    }

    public function down(): void
    {
        foreach (['prescriptions', 'medical_documents'] as $table) {
            Schema::table($table, fn (Blueprint $t) => $t->dropColumn('verify_token'));
        }
    }
};
