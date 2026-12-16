<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    public const METHODS = ['cash', 'card', 'cheque', 'transfer'];

    protected function casts(): array
    {
        return ['paid_at' => 'datetime', 'is_regularization' => 'boolean'];
    }

    protected static function booted(): void
    {
        // RG-FA-05: nothing changes in a closed cash session.
        $guard = function (Payment $p) {
            $session = CashSession::query()->find($p->cash_session_id);
            if ($session?->closed_at) {
                throw new \LogicException('Session de caisse clôturée : passez par une régularisation.');
            }
        };
        static::creating($guard);
        static::updating($guard);
        static::deleting(fn () => throw new \LogicException('Un paiement ne se supprime pas.'));
    }

    /** @return BelongsTo<Invoice, $this> */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    /** @return BelongsTo<User, $this> */
    public function receivedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'received_by');
    }
}
