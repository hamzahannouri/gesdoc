<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;

/** DO-06: the doctor's objective for one test and one patient. */
class PatientLabTarget extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['low' => 'float', 'high' => 'float'];
    }
}
