<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** 4.8 AMO, mutuelles, tiers payant and prior authorizations. */
return new class extends Migration
{
    private const TENANT_TABLES = ['cabinet_conventions', 'prior_authorizations'];

    public function up(): void
    {
        // RG-AM-01: reference list kept by the platform super-administrator.
        Schema::create('insurance_organisms', function (Blueprint $table) {
            $table->id();
            $table->string('code', 30)->unique();
            $table->string('name');
            $table->string('name_ar')->nullable();
            $table->string('kind'); // amo, mutuelle, assurance
            $table->string('form_name')->nullable(); // name of the paper form
            $table->unsignedTinyInteger('default_rate')->nullable(); // usual share paid by the organism, in %
            $table->boolean('active')->default(true);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        $now = now();
        DB::table('insurance_organisms')->insert([
            ['code' => 'CNSS', 'name' => 'CNSS (AMO)', 'name_ar' => 'الصندوق الوطني للضمان الاجتماعي', 'kind' => 'amo', 'form_name' => 'Feuille de soins CNSS', 'default_rate' => 70, 'active' => true, 'notes' => null, 'created_at' => $now, 'updated_at' => $now],
            ['code' => 'CNOPS', 'name' => 'CNOPS (AMO)', 'name_ar' => 'الصندوق الوطني لمنظمات الاحتياط الاجتماعي', 'kind' => 'amo', 'form_name' => 'Feuille de soins CNOPS', 'default_rate' => 80, 'active' => true, 'notes' => 'Transfert prévu vers la CNSS (loi 54-23), date à confirmer.', 'created_at' => $now, 'updated_at' => $now],
            ['code' => 'MUTUELLE', 'name' => 'Mutuelle (autre)', 'name_ar' => 'تعاضدية (أخرى)', 'kind' => 'mutuelle', 'form_name' => null, 'default_rate' => null, 'active' => true, 'notes' => null, 'created_at' => $now, 'updated_at' => $now],
            ['code' => 'ASSURANCE', 'name' => 'Assurance privée (autre)', 'name_ar' => 'تأمين خاص (آخر)', 'kind' => 'assurance', 'form_name' => null, 'default_rate' => null, 'active' => true, 'notes' => null, 'created_at' => $now, 'updated_at' => $now],
        ]);

        Schema::table('patients', function (Blueprint $table) {
            $table->foreignId('insurance_organism_id')->nullable()->constrained()->nullOnDelete();
        });
        $map = ['amo_cnss' => 'CNSS', 'cnops' => 'CNOPS', 'mutuelle' => 'MUTUELLE', 'assurance' => 'ASSURANCE'];
        foreach ($map as $type => $code) {
            DB::statement('update patients set insurance_organism_id = (select id from insurance_organisms where code = ?) where coverage_type = ?', [$code, $type]);
        }

        // AM-03: tiers payant only where the cabinet has a convention with the organism.
        Schema::create('cabinet_conventions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('insurance_organism_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('rate'); // share paid by the organism, in %
            $table->boolean('active')->default(true);
            $table->string('notes')->nullable();
            $table->timestamps();
            $table->unique(['cabinet_id', 'insurance_organism_id']);
        });

        // AM-04
        Schema::create('prior_authorizations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained()->cascadeOnDelete();
            $table->foreignId('insurance_organism_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('doctor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('subject');
            $table->date('requested_on');
            $table->string('status')->default('pending'); // pending, approved, rejected, cancelled
            $table->date('decided_on')->nullable();
            $table->string('reference')->nullable();
            $table->date('last_follow_up_on')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();
            $table->index(['cabinet_id', 'status']);
        });

        // RG-AM-02: cotation = key letter and coefficient.
        Schema::table('acts', function (Blueprint $table) {
            $table->decimal('coefficient', 6, 2)->nullable();
        });

        Schema::table('invoices', function (Blueprint $table) {
            $table->foreignId('insurance_organism_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedTinyInteger('organism_rate')->nullable();
            $table->string('claim_status')->nullable(); // to_send, sent, paid, rejected
            $table->string('claim_reference')->nullable();
            $table->date('claim_sent_on')->nullable();
            $table->date('organism_paid_on')->nullable();
            $table->bigInteger('organism_paid_cents')->nullable();
            $table->string('claim_note')->nullable();
        });

        if (DB::getDriverName() === 'pgsql') {
            foreach (self::TENANT_TABLES as $t) {
                DB::statement("ALTER TABLE {$t} ENABLE ROW LEVEL SECURITY");
                DB::statement("ALTER TABLE {$t} FORCE ROW LEVEL SECURITY");
                DB::statement(<<<SQL
                    CREATE POLICY tenant_isolation ON {$t}
                    USING (
                        nullif(current_setting('app.cabinet_id', true), '') IS NULL
                        OR cabinet_id = nullif(current_setting('app.cabinet_id', true), '')::bigint
                    )
                    WITH CHECK (
                        nullif(current_setting('app.cabinet_id', true), '') IS NULL
                        OR cabinet_id = nullif(current_setting('app.cabinet_id', true), '')::bigint
                    )
                SQL);
            }
        }
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->dropConstrainedForeignId('insurance_organism_id');
            $table->dropColumn(['organism_rate', 'claim_status', 'claim_reference', 'claim_sent_on', 'organism_paid_on', 'organism_paid_cents', 'claim_note']);
        });
        Schema::table('acts', fn (Blueprint $t) => $t->dropColumn('coefficient'));
        Schema::dropIfExists('prior_authorizations');
        Schema::dropIfExists('cabinet_conventions');
        Schema::table('patients', fn (Blueprint $t) => $t->dropConstrainedForeignId('insurance_organism_id'));
        Schema::dropIfExists('insurance_organisms');
    }
};
