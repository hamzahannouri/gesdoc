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

    public function set(?Cabinet $cabinet, ?Membership $membership = null): void
    {
        $this->cabinet = $cabinet;
        $this->membership = $membership;

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("select set_config('app.cabinet_id', ?, false)", [$cabinet ? (string) $cabinet->id : '']);
        }
    }

    public function clear(): void
    {
        $this->set(null);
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
        $this->set($cabinet, $membership);

        try {
            return $callback();
        } finally {
            $this->set(...$previous);
        }
    }
}
