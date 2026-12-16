<?php

namespace App\Services\Stock;

use App\Models\StockItem;
use App\Models\StockLot;
use App\Models\StockMovement;
use App\Services\Audit;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * SK-01: stock of consumables and vaccines. Quantities move only through this service,
 * which keeps one movement per change and the item total in step with its lots.
 */
class StockService
{
    /** Lots that expire within this many days are flagged. */
    public const EXPIRY_WARNING_DAYS = 30;

    public function receive(StockItem $item, int $quantity, ?string $lotNumber, ?string $expiresOn, ?string $reason = null): StockLot
    {
        return $this->locked($item, function (StockItem $item) use ($quantity, $lotNumber, $expiresOn, $reason) {
            $lotNumber = $lotNumber !== null && trim($lotNumber) !== '' ? trim($lotNumber) : null;
            $lot = $item->lots()->where('lot_number', $lotNumber)
                ->when($expiresOn, fn ($q) => $q->whereDate('expires_on', $expiresOn), fn ($q) => $q->whereNull('expires_on'))
                ->first();
            if ($lot) {
                $lot->increment('quantity', $quantity);
            } else {
                $lot = $item->lots()->create(['lot_number' => $lotNumber, 'expires_on' => $expiresOn, 'received_on' => today(), 'quantity' => $quantity]);
            }
            $this->movement($item, $lot, 'in', $quantity, $reason);

            return $lot;
        });
    }

    /**
     * Takes from the lots that expire first (FEFO). Expired lots are never used.
     *
     * @return list<array{lot: ?string, quantity: int}>
     */
    public function use(StockItem $item, int $quantity, ?string $reason = null): array
    {
        return $this->locked($item, function (StockItem $item) use ($quantity, $reason) {
            $lots = $item->lots()->where('quantity', '>', 0)
                ->where(fn ($q) => $q->whereNull('expires_on')->orWhereDate('expires_on', '>=', today()))
                ->orderByRaw('expires_on is null, expires_on asc')->orderBy('id')->lockForUpdate()->get();
            $available = (int) $lots->sum('quantity');
            if ($available < $quantity) {
                throw ValidationException::withMessages(['quantity' => __('Stock utilisable insuffisant : :n disponible(s), hors produits périmés.', ['n' => $available])]);
            }

            $taken = [];
            $left = $quantity;
            foreach ($lots as $lot) {
                $n = min($left, $lot->quantity);
                $lot->decrement('quantity', $n);
                $this->movement($item, $lot, 'out', -$n, $reason);
                $taken[] = ['lot' => $lot->lot_number, 'quantity' => $n];
                if (($left -= $n) === 0) {
                    break;
                }
            }

            return $taken;
        });
    }

    /** Inventory: sets the counted quantity of a lot. */
    public function adjust(StockLot $lot, int $counted, string $reason): void
    {
        $this->locked($lot->item, function (StockItem $item) use ($lot, $counted, $reason) {
            $lot = $lot->fresh();
            $delta = $counted - $lot->quantity;
            if ($delta === 0) {
                return;
            }
            $lot->update(['quantity' => $counted]);
            $this->movement($item, $lot, 'adjust', $delta, $reason);
        });
    }

    /** Throws away what is left of a lot (expired, broken). */
    public function discard(StockLot $lot, string $reason): void
    {
        $this->locked($lot->item, function (StockItem $item) use ($lot, $reason) {
            $lot = $lot->fresh();
            if ($lot->quantity <= 0) {
                return;
            }
            $this->movement($item, $lot, 'discard', -$lot->quantity, $reason);
            $lot->update(['quantity' => 0]);
        });
    }

    /** @return array{low: int, out: int, expiring: int, expired: int} */
    public function alerts(): array
    {
        $items = StockItem::query()->where('active', true);
        $lots = StockLot::query()->where('quantity', '>', 0)->whereHas('item', fn ($q) => $q->where('active', true));

        return [
            'low' => (clone $items)->where('alert_threshold', '>', 0)->whereColumn('quantity', '<=', 'alert_threshold')->where('quantity', '>', 0)->count(),
            'out' => (clone $items)->where('alert_threshold', '>', 0)->where('quantity', '<=', 0)->count(),
            'expiring' => (clone $lots)->whereBetween('expires_on', [today()->toDateString(), today()->addDays(self::EXPIRY_WARNING_DAYS)->toDateString()])->count(),
            'expired' => (clone $lots)->whereDate('expires_on', '<', today())->count(),
        ];
    }

    /** @template T  @param callable(StockItem): T $callback  @return T */
    private function locked(StockItem $item, callable $callback): mixed
    {
        return DB::transaction(function () use ($item, $callback) {
            $item = StockItem::query()->lockForUpdate()->findOrFail($item->id);
            $result = $callback($item);
            $item->forceFill(['quantity' => (int) $item->lots()->sum('quantity')])->save();

            return $result;
        });
    }

    private function movement(StockItem $item, StockLot $lot, string $kind, int $quantity, ?string $reason): void
    {
        $movement = StockMovement::create([
            'stock_item_id' => $item->id, 'stock_lot_id' => $lot->id, 'kind' => $kind, 'quantity' => $quantity,
            'reason' => $reason, 'user_id' => auth()->id(), 'created_at' => CarbonImmutable::now(),
        ]);
        Audit::log('stock.'.$kind, $movement, ['item' => $item->name, 'lot' => $lot->lot_number, 'quantity' => $quantity]);
    }
}
