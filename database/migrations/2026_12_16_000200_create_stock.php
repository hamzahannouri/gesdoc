<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Section 4.15 (SK-01): simple stock of consumables and vaccines, with alert threshold and expiry dates. */
return new class extends Migration
{
    private const TABLES = ['stock_items', 'stock_lots', 'stock_movements'];

    public function up(): void
    {
        Schema::create('stock_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->string('name', 120);
            $table->string('category', 20)->default('consommable'); // consommable, vaccin, medicament, autre
            $table->string('unit', 30)->default('unité');
            $table->unsignedInteger('alert_threshold')->default(0);
            $table->integer('quantity')->default(0); // sum of the lots, kept up to date by StockService
            $table->boolean('active')->default(true);
            $table->string('notes', 500)->nullable();
            $table->timestamps();
            $table->unique(['cabinet_id', 'name']);
        });

        // One row per batch received: lot number and expiry date (FEFO on the way out).
        Schema::create('stock_lots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stock_item_id')->constrained()->cascadeOnDelete();
            $table->string('lot_number', 60)->nullable();
            $table->date('expires_on')->nullable();
            $table->date('received_on');
            $table->integer('quantity')->default(0);
            $table->timestamps();
            $table->index(['stock_item_id', 'expires_on']);
        });

        // Every change of quantity, never edited: in, out, adjust (inventory), discard (expired or broken).
        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cabinet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stock_item_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stock_lot_id')->nullable()->constrained()->nullOnDelete();
            $table->string('kind', 10);
            $table->integer('quantity'); // signed
            $table->string('reason', 255)->nullable();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at');
            $table->index(['stock_item_id', 'created_at']);
        });

        if (DB::getDriverName() === 'pgsql') {
            $check = "nullif(current_setting('app.cabinet_id', true), '') IS NULL OR cabinet_id = nullif(current_setting('app.cabinet_id', true), '')::bigint";
            foreach (self::TABLES as $t) {
                DB::statement("ALTER TABLE {$t} ENABLE ROW LEVEL SECURITY");
                DB::statement("ALTER TABLE {$t} FORCE ROW LEVEL SECURITY");
                DB::statement("CREATE POLICY tenant_isolation ON {$t} USING ({$check}) WITH CHECK ({$check})");
            }
        }
    }

    public function down(): void
    {
        foreach (array_reverse(self::TABLES) as $t) {
            Schema::dropIfExists($t);
        }
    }
};
