<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');
            DB::statement('CREATE EXTENSION IF NOT EXISTS unaccent');
        }

        Schema::create('cabinets', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('specialty')->default('Médecine générale');
            $table->string('address')->nullable();
            $table->string('city')->nullable();
            $table->string('phone')->nullable();
            $table->string('email')->nullable();
            $table->string('inpe')->nullable();
            $table->string('ordre_number')->nullable();
            $table->string('ice')->nullable();
            $table->string('tax_id')->nullable();
            $table->string('logo_path')->nullable();
            $table->string('timezone')->default('Africa/Casablanca');
            $table->string('locale', 5)->default('fr');
            $table->string('status')->default('active'); // active, trial, read_only, suspended (lot 2)
            $table->json('settings')->nullable();
            $table->timestamps();
        });

        Schema::table('users', function (Blueprint $table) {
            $table->string('phone')->nullable()->after('email');
            $table->string('locale', 5)->default('fr')->after('phone');
            $table->boolean('is_active')->default(true)->after('locale');
            $table->boolean('is_super_admin')->default(false)->after('is_active');
            $table->foreignId('current_cabinet_id')->nullable()->after('is_super_admin')->constrained('cabinets')->nullOnDelete();
            $table->string('specialty')->nullable();
            $table->string('inpe')->nullable();
            $table->string('ordre_number')->nullable();
            $table->string('title')->nullable(); // "Dr"
        });

        Schema::create('memberships', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('role'); // titulaire, collaborateur, assistante, admin
            $table->json('permissions')->nullable(); // fine-grained overrides: {"ability": true|false}
            $table->boolean('is_active')->default(true);
            $table->boolean('offline_allowed')->default(false);
            $table->timestamp('clinical_access_until')->nullable(); // RG-ACC-03 delegation
            $table->foreignId('clinical_access_granted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('color', 9)->nullable();
            $table->timestamps();
            $table->unique(['cabinet_id', 'user_id']);
        });

        Schema::create('sequences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->string('key');
            $table->unsignedSmallInteger('year');
            $table->unsignedBigInteger('value')->default(0);
            $table->unique(['cabinet_id', 'key', 'year']);
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->nullable()->index();
            $table->foreignId('user_id')->nullable()->index();
            $table->string('action');
            $table->string('subject_type')->nullable();
            $table->unsignedBigInteger('subject_id')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->json('meta')->nullable();
            $table->char('prev_hash', 64)->nullable();
            $table->char('hash', 64);
            $table->timestamp('created_at');
            $table->index(['subject_type', 'subject_id']);
            $table->index(['cabinet_id', 'created_at']);
        });

        if (DB::getDriverName() === 'pgsql') {
            // EX-SEC-05: the audit log is append-only, even for the application user.
            DB::unprepared(<<<'SQL'
                CREATE OR REPLACE FUNCTION audit_logs_block_changes() RETURNS trigger AS $$
                BEGIN
                    RAISE EXCEPTION 'audit_logs is append-only';
                END;
                $$ LANGUAGE plpgsql;
                CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON audit_logs
                    FOR EACH ROW EXECUTE FUNCTION audit_logs_block_changes();
            SQL);
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::unprepared('DROP TRIGGER IF EXISTS audit_logs_no_update ON audit_logs; DROP FUNCTION IF EXISTS audit_logs_block_changes();');
        }
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('sequences');
        Schema::dropIfExists('memberships');
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('current_cabinet_id');
            $table->dropColumn(['phone', 'locale', 'is_active', 'is_super_admin', 'specialty', 'inpe', 'ordre_number', 'title']);
        });
        Schema::dropIfExists('cabinets');
    }
};
