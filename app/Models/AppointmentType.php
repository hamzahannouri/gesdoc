<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;

class AppointmentType extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['active' => 'boolean', 'online' => 'boolean'];
    }
}
