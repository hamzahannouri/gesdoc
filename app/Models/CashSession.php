<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CashSession extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    protected function casts(): array
    {
        return ['opened_at' => 'datetime', 'closed_at' => 'datetime', 'totals' => 'array'];
    }

    /** @return HasMany<Payment, $this> */
    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    /** @return BelongsTo<User, $this> */
    public function openedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    /** @return BelongsTo<User, $this> */
    public function closedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public static function current(): ?self
    {
        return self::query()->whereNull('closed_at')->latest('opened_at')->first();
    }

    /** @return array<string,int> totals by payment method */
    public function totalsByMethod(): array
    {
        $totals = ['cash' => 0, 'card' => 0, 'cheque' => 0, 'transfer' => 0];
        foreach ($this->payments()->get() as $p) {
            $totals[$p->method] = ($totals[$p->method] ?? 0) + $p->amount_cents;
        }

        return $totals;
    }

    public function expectedCashCents(): int
    {
        return $this->opening_float_cents + $this->totalsByMethod()['cash'];
    }
}
