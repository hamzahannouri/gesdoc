<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * SaaS platform: plans, subscriptions, subscription payments, usage measures,
 * métier and extra modules of a cabinet, Google sign-in.
 * None of these tables holds patient data: the platform admin works only with them.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->string('name');
            $table->unsignedInteger('price_monthly_cents')->default(0);
            $table->unsignedInteger('price_yearly_cents')->default(0);
            $table->unsignedSmallInteger('max_users')->nullable(); // null = unlimited
            $table->unsignedInteger('storage_limit_mb')->nullable();
            $table->json('modules')->nullable();
            $table->boolean('is_active')->default(true);
            $table->unsignedSmallInteger('position')->default(0);
            $table->timestamps();
        });

        Schema::table('cabinets', function (Blueprint $table) {
            $table->string('metier')->default('generaliste')->after('specialty');
            $table->json('extra_modules')->nullable()->after('metier');
        });

        Schema::create('subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('plan_id')->constrained();
            $table->string('billing_cycle')->default('monthly'); // monthly, yearly
            $table->string('status')->default('trial');          // trial, active, suspended, cancelled
            $table->date('started_on');
            $table->date('current_period_end');
            $table->unsignedSmallInteger('grace_days')->nullable(); // null = platform default
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('subscription_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('subscription_id')->constrained()->cascadeOnDelete();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('amount_cents');
            $table->date('paid_on');
            $table->string('method'); // virement, especes, cheque, carte
            $table->string('reference')->nullable();
            $table->date('period_start');
            $table->date('period_end');
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['cabinet_id', 'paid_on']);
        });

        // Volume measures only (counts and bytes), never content.
        Schema::create('cabinet_usages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('db_bytes')->default(0);
            $table->unsignedBigInteger('file_bytes')->default(0);
            $table->unsignedInteger('patients_count')->default(0);
            $table->unsignedInteger('consultations_count')->default(0);
            $table->unsignedInteger('documents_count')->default(0);
            $table->unsignedSmallInteger('active_users_count')->default(0);
            $table->timestamp('measured_at');
            $table->index(['cabinet_id', 'measured_at']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->string('google_id')->nullable()->unique()->after('email');
            $table->timestamp('last_login_at')->nullable();
        });

        // Default plans, then a subscription for every cabinet that already exists
        // (largest plan, one year, so nothing changes for them).
        $now = now();
        foreach (config('saas.default_plans') as $i => $plan) {
            DB::table('plans')->insert([...$plan, 'modules' => json_encode($plan['modules']), 'position' => $i, 'is_active' => true, 'created_at' => $now, 'updated_at' => $now]);
        }
        $largest = DB::table('plans')->where('code', 'clinique')->value('id');
        foreach (DB::table('cabinets')->pluck('id') as $cabinetId) {
            DB::table('subscriptions')->insert([
                'cabinet_id' => $cabinetId,
                'plan_id' => $largest,
                'billing_cycle' => 'yearly',
                'status' => 'active',
                'started_on' => $now->toDateString(),
                'current_period_end' => $now->copy()->addYear()->toDateString(),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['google_id']);
            $table->dropColumn(['google_id', 'last_login_at']);
        });
        Schema::dropIfExists('cabinet_usages');
        Schema::dropIfExists('subscription_payments');
        Schema::dropIfExists('subscriptions');
        Schema::table('cabinets', function (Blueprint $table) {
            $table->dropColumn(['metier', 'extra_modules']);
        });
        Schema::dropIfExists('plans');
    }
};
