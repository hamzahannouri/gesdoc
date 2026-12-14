<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Section 4.13 and chapter 8: plans, trial, subscription, GesDoc invoices, promo codes, announcements. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();          // essentiel, pro, groupe
            $table->string('name');
            $table->unsignedInteger('monthly_price_cents')->nullable(); // null: on quote
            $table->unsignedSmallInteger('max_doctors')->nullable();     // null: unlimited
            $table->unsignedSmallInteger('max_users')->nullable();
            $table->unsignedInteger('sms_per_month')->default(0);
            $table->unsignedInteger('storage_mb')->nullable();
            $table->json('features')->nullable();      // sms_reminders, amo, advanced_stats
            $table->boolean('public')->default(true);  // offered at sign-up and on the subscription page
            $table->boolean('active')->default(true);
            $table->unsignedSmallInteger('position')->default(0);
            $table->timestamps();
        });

        Schema::table('cabinets', function (Blueprint $table) {
            $table->foreignId('plan_id')->nullable()->after('status')->constrained('plans')->nullOnDelete();
            $table->foreignId('next_plan_id')->nullable()->after('plan_id')->constrained('plans')->nullOnDelete();
            $table->string('billing_cycle', 10)->default('monthly')->after('next_plan_id'); // monthly, yearly
            $table->string('next_billing_cycle', 10)->nullable()->after('billing_cycle');  // change at the next renewal
            $table->timestamp('trial_ends_at')->nullable()->after('billing_cycle');
            $table->timestamp('period_ends_at')->nullable()->after('trial_ends_at');
            $table->timestamp('status_changed_at')->nullable()->after('period_ends_at');
            $table->timestamp('cancelled_at')->nullable()->after('status_changed_at');
            $table->timestamp('onboarded_at')->nullable()->after('cancelled_at');
            $table->date('sms_allowance_on')->nullable()->after('onboarded_at');
            $table->unsignedBigInteger('promo_code_id')->nullable()->after('sms_allowance_on');
            $table->unsignedTinyInteger('promo_months_left')->default(0)->after('promo_code_id');
        });
        // Cabinets that existed before lot 2 (pilot) keep working with no plan and no limits.
        DB::table('cabinets')->update(['onboarded_at' => now()]);

        Schema::create('promo_codes', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->unsignedTinyInteger('percent_off');
            $table->unsignedTinyInteger('months')->default(1);
            $table->unsignedInteger('max_uses')->nullable();
            $table->unsignedInteger('uses')->default(0);
            $table->date('expires_on')->nullable();
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('subscription_invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('plan_id')->nullable()->constrained()->nullOnDelete();
            $table->string('number')->unique();        // GD-2026-000001, one series for the platform
            $table->string('label');
            $table->date('period_start');
            $table->date('period_end');
            $table->bigInteger('amount_cents');        // before tax
            $table->bigInteger('discount_cents')->default(0);
            $table->bigInteger('tax_cents')->default(0);
            $table->bigInteger('total_cents');
            $table->string('promo_code')->nullable();
            $table->string('status')->default('due');  // due, paid, void
            $table->string('payment_method')->nullable(); // transfer, card
            $table->string('payment_reference')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->json('applies')->nullable();       // what happens when it is paid: plan, cycle, period end
            $table->timestamps();
        });

        // GesDoc's own invoices follow one series for the whole platform.
        Schema::create('platform_sequences', function (Blueprint $table) {
            $table->id();
            $table->string('key');
            $table->unsignedSmallInteger('year');
            $table->unsignedBigInteger('value')->default(0);
            $table->unique(['key', 'year']);
        });

        Schema::create('announcements', function (Blueprint $table) {
            $table->id();
            $table->string('level')->default('info'); // info, maintenance
            $table->string('message_fr', 500);
            $table->string('message_ar', 500)->nullable();
            $table->timestamp('starts_at');
            $table->timestamp('ends_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE subscription_invoices ENABLE ROW LEVEL SECURITY');
            DB::statement('ALTER TABLE subscription_invoices FORCE ROW LEVEL SECURITY');
            $check = "nullif(current_setting('app.cabinet_id', true), '') IS NULL OR cabinet_id = nullif(current_setting('app.cabinet_id', true), '')::bigint";
            DB::statement("CREATE POLICY tenant_isolation ON subscription_invoices USING ({$check}) WITH CHECK ({$check})");
        }

        $features = fn (array $f) => json_encode($f);
        DB::table('plans')->insert([
            ['code' => 'essentiel', 'name' => 'Essentiel', 'monthly_price_cents' => 34900, 'max_doctors' => 1, 'max_users' => 2, 'sms_per_month' => 0, 'storage_mb' => 5 * 1024,
                'features' => $features([]), 'public' => true, 'active' => true, 'position' => 1, 'created_at' => now(), 'updated_at' => now()],
            ['code' => 'pro', 'name' => 'Pro', 'monthly_price_cents' => 64900, 'max_doctors' => 3, 'max_users' => 6, 'sms_per_month' => 300, 'storage_mb' => 25 * 1024,
                'features' => $features(['sms_reminders', 'amo', 'advanced_stats']), 'public' => true, 'active' => true, 'position' => 2, 'created_at' => now(), 'updated_at' => now()],
            ['code' => 'groupe', 'name' => 'Cabinet groupé', 'monthly_price_cents' => null, 'max_doctors' => null, 'max_users' => null, 'sms_per_month' => 0, 'storage_mb' => null,
                'features' => $features(['sms_reminders', 'amo', 'advanced_stats']), 'public' => false, 'active' => true, 'position' => 3, 'created_at' => now(), 'updated_at' => now()],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('announcements');
        Schema::dropIfExists('subscription_invoices');
        Schema::dropIfExists('platform_sequences');
        Schema::dropIfExists('promo_codes');
        Schema::table('cabinets', function (Blueprint $table) {
            $table->dropConstrainedForeignId('plan_id');
            $table->dropConstrainedForeignId('next_plan_id');
            $table->dropColumn(['billing_cycle', 'next_billing_cycle', 'promo_code_id', 'promo_months_left', 'trial_ends_at', 'period_ends_at', 'status_changed_at', 'cancelled_at', 'onboarded_at', 'sms_allowance_on']);
        });
        Schema::dropIfExists('plans');
    }
};
