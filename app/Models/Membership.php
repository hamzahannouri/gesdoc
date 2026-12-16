<?php

namespace App\Models;

use App\Enums\Role;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Membership extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'permissions' => 'array',
            'is_active' => 'boolean',
            'offline_allowed' => 'boolean',
            'clinical_access_until' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<Cabinet, $this> */
    public function cabinet(): BelongsTo
    {
        return $this->belongsTo(Cabinet::class);
    }

    public function roleEnum(): Role
    {
        return Role::from($this->role);
    }

    /** @return list<string> */
    public function abilities(): array
    {
        $abilities = $this->roleEnum()->abilities();

        // RG-ACC-03: time-limited delegation of clinical reading to a non-clinical role.
        if ($this->clinical_access_until && $this->clinical_access_until->isFuture()) {
            $abilities[] = 'clinical.read';
        }

        foreach ($this->permissions ?? [] as $ability => $granted) {
            if ($granted) {
                $abilities[] = $ability;
            } else {
                $abilities = array_values(array_diff($abilities, [$ability]));
            }
        }

        return array_values(array_unique($abilities));
    }

    public function can(string $ability): bool
    {
        return $this->is_active && in_array($ability, $this->abilities(), true);
    }
}
