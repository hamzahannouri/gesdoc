<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('medications', function (Blueprint $table) {
            // Code of the official list, used to update a medication on a new import.
            $table->string('code', 40)->nullable()->unique();
            $table->unsignedTinyInteger('reimbursement_rate')->nullable();
            $table->boolean('is_generic')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('medications', function (Blueprint $table) {
            $table->dropColumn(['code', 'reimbursement_rate', 'is_generic']);
        });
    }
};
