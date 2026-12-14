<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cash_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('opened_by')->constrained('users');
            $table->timestamp('opened_at');
            $table->unsignedInteger('opening_float_cents')->default(0);
            $table->foreignId('closed_by')->nullable()->constrained('users');
            $table->timestamp('closed_at')->nullable();
            $table->bigInteger('expected_cash_cents')->nullable();
            $table->bigInteger('counted_cash_cents')->nullable();
            $table->bigInteger('difference_cents')->nullable();
            $table->string('difference_reason')->nullable();
            $table->json('totals')->nullable(); // by payment method at closing
            $table->timestamps();
        });

        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->constrained();
            $table->foreignId('doctor_id')->nullable()->constrained('users');
            $table->string('number'); // NH-2026-000123 (RG-FA-01)
            $table->timestamp('issued_at');
            $table->bigInteger('subtotal_cents');
            $table->bigInteger('discount_cents')->default(0);
            $table->string('discount_reason')->nullable();
            $table->foreignId('discount_approved_by')->nullable()->constrained('users');
            $table->bigInteger('total_cents');
            $table->bigInteger('organism_share_cents')->default(0); // lot 2 (tiers payant)
            $table->string('status')->default('unpaid'); // unpaid, partial, paid, cancelled
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();
            $table->unique(['cabinet_id', 'number']);
        });

        Schema::table('performed_acts', function (Blueprint $table) {
            $table->foreign('invoice_id')->references('id')->on('invoices')->nullOnDelete();
        });

        Schema::create('invoice_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('invoice_id')->constrained()->cascadeOnDelete();
            $table->foreignId('performed_act_id')->nullable()->constrained()->nullOnDelete();
            $table->string('code')->nullable();
            $table->string('label');
            $table->unsignedSmallInteger('quantity')->default(1);
            $table->bigInteger('unit_price_cents');
            $table->bigInteger('total_cents');
        });

        Schema::create('credit_notes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('invoice_id')->constrained();
            $table->string('number'); // AV-2026-000001
            $table->bigInteger('amount_cents');
            $table->string('reason');
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();
            $table->unique(['cabinet_id', 'number']);
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('invoice_id')->constrained();
            $table->foreignId('cash_session_id')->constrained();
            $table->bigInteger('amount_cents'); // negative for a regularization / refund
            $table->string('method'); // cash, card, cheque, transfer
            $table->string('reference')->nullable();
            $table->boolean('is_regularization')->default(false);
            $table->string('note')->nullable();
            $table->foreignId('received_by')->constrained('users');
            $table->timestamp('paid_at');
            $table->timestamps();
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->date('spent_on');
            $table->string('category');
            $table->string('label');
            $table->bigInteger('amount_cents');
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('credit_notes');
        Schema::dropIfExists('invoice_lines');
        Schema::table('performed_acts', fn (Blueprint $t) => $t->dropForeign(['invoice_id']));
        Schema::dropIfExists('invoices');
        Schema::dropIfExists('cash_sessions');
    }
};
