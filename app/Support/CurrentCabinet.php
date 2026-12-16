<?php

namespace App\Support;

use App\Enums\Role;
use App\Models\Cabinet;
use App\Models\Membership;
use Illuminate\Support\Facades\DB;

/**
 * Holds the cabinet the current request works in. Every tenant model is filtered by it
 * (BelongsToCabinet) and PostgreSQL RLS receives the same id as a second barrier.
 */
class CurrentCabinet
{
    private ?Cabinet $cabinet = null;

    private ?Membership $membership = null;

    /** True for platform (super-admin) requests: no tenant row can be read or written. */
    private bool $locked = false;

    public function set(?Cabinet $cabinet, ?Membership $membership = null): void
    {
        $this->cabinet = $cabinet;
        $this->membership = $membership;
        $this->locked = false;

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("select set_config('app.cabinet_id', ?, false)", [$cabinet ? (string) $cabinet->id : '']);
        }
    }

    public function clear(): void
    {
        $this->set(null);
    }

    /**
     * Platform requests: the platform admin works outside every cabinet and must not see
     * patient data. The Eloquent scope then matches no row, and RLS gets a cabinet id
     * that does not exist, so raw SQL on tenant tables returns nothing either.
     */
    public function lockOut(): void
    {
        $this->cabinet = null;
        $this->membership = null;
        $this->locked = true;

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("select set_config('app.cabinet_id', '0', false)");
        }
    }

    public function isLocked(): bool
    {
        return $this->locked;
    }

    public function cabinet(): ?Cabinet
    {
        return $this->cabinet;
    }

    public function id(): ?int
    {
        return $this->cabinet?->id;
    }

    public function membership(): ?Membership
    {
        return $this->membership;
    }

    public function role(): ?Role
    {
        return $this->membership?->roleEnum();
    }

    public function can(string $ability): bool
    {
        return $this->membership?->can($ability) ?? false;
    }

    /**
     * Run a callback inside another cabinet (seeders, tests, console).
     */
    public function runAs(Cabinet $cabinet, callable $callback, ?Membership $membership = null): mixed
    {
        $previous = [$this->cabinet, $this->membership];
        $wasLocked = $this->locked;
        $this->set($cabinet, $membership);

        try {
            return $callback();
        } finally {
            $wasLocked ? $this->lockOut() : $this->set(...$previous);
        }
    }
}
