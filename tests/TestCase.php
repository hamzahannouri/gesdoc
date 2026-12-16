<?php

namespace Tests;

use App\Models\Cabinet;
use App\Models\Membership;
use App\Models\User;
use App\Support\CurrentCabinet;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Fortify\Features;

abstract class TestCase extends BaseTestCase
{
    protected function skipUnlessFortifyHas(string $feature, ?string $message = null): void
    {
        if (! Features::enabled($feature)) {
            $this->markTestSkipped($message ?? "Fortify feature [{$feature}] is not enabled.");
        }
    }

    protected function makeCabinet(string $name = ''): Cabinet
    {
        return Cabinet::create(['name' => $name ?: 'Cabinet '.Str::random(5), 'city' => 'Casablanca', 'settings' => [], 'onboarded_at' => now()]);
    }

    /** A user with an active membership in the cabinet (a new cabinet when none is given). */
    protected function member(string $role = 'titulaire', ?Cabinet $cabinet = null, array $attributes = []): User
    {
        $cabinet ??= $this->makeCabinet();
        $user = User::factory()->create(['current_cabinet_id' => $cabinet->id] + $attributes);
        Membership::create(['cabinet_id' => $cabinet->id, 'user_id' => $user->id, 'role' => $role, 'is_active' => true]);

        return $user;
    }

    /**
     * Row-level security and the append-only trigger exist only in PostgreSQL. On MySQL
     * (Hostinger shared hosting, demo data only) these barriers are absent by design.
     */
    protected function requiresPostgres(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('PostgreSQL only: row-level security.');
        }
    }

    /** Run code (model factories, direct inserts) inside a cabinet, as the seeders do. */
    protected function inCabinet(Cabinet $cabinet, callable $callback): mixed
    {
        return app(CurrentCabinet::class)->runAs($cabinet, $callback);
    }

    protected function tearDown(): void
    {
        if ($this->app) {
            app(CurrentCabinet::class)->clear();
        }
        parent::tearDown();
    }
}
