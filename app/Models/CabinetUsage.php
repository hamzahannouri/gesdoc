<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Volume of a cabinet's data (counts and bytes only), for hosting capacity planning. */
class CabinetUsage extends Model
{
    public $timestamps = false;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['measured_at' => 'datetime'];
    }

    public function totalBytes(): int
    {
        return (int) $this->db_bytes + (int) $this->file_bytes;
    }
}
