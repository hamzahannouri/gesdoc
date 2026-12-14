<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;

/** RG-RA-04: every change of a cabinet's SMS credit balance. */
class SmsCreditMovement extends Model
{
    use BelongsToCabinet;

    public const UPDATED_AT = null;

    protected $guarded = ['id', 'cabinet_id'];
}
