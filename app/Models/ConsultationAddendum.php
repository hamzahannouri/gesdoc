<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ConsultationAddendum extends Model
{
    use BelongsToCabinet;

    protected $table = 'consultation_addenda';

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['body' => 'encrypted'];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
