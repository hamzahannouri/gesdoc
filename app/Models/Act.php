<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;

class Act extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    public const KINDS = ['consultation', 'technique', 'vaccination', 'chirurgie', 'produit'];

    protected function casts(): array
    {
        return ['active' => 'boolean'];
    }
}
