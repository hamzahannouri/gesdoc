<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 Volume of a cabinet's data (counts and bytes only), for hosting capacity planning.
 *
 * @property int $id
 * @property int $cabinet_id
 * @property int $db_bytes
 * @property int $file_bytes
 * @property int $patients_count
 * @property int $consultations_count
 * @property int $documents_count
 * @property int $active_users_count
 * @property Carbon $measured_at
 * @property string|null $cabinet_name
 */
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
