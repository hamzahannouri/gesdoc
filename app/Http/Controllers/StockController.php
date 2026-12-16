<?php

namespace App\Http\Controllers;

use App\Models\StockItem;
use App\Models\StockLot;
use App\Models\StockMovement;
use App\Services\Audit;
use App\Services\Stock\StockService;
use App\Support\CurrentCabinet;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Section 4.15 (SK-01): stock of consumables and vaccines. */
class StockController extends Controller
{
    public function __construct(private StockService $stock) {}

    public function index(Request $request)
    {
        $soon = today()->addDays(StockService::EXPIRY_WARNING_DAYS);
        $items = StockItem::query()->with(['lots' => fn ($q) => $q->where('quantity', '>', 0)->orderByRaw('expires_on is null, expires_on asc')])
            ->when(! $request->boolean('archives'), fn ($q) => $q->where('active', true))
            ->orderBy('name')->get();
        $selected = $request->integer('article') ? $items->firstWhere('id', $request->integer('article')) : null;

        return Inertia::render('stock/index', [
            'categories' => collect(StockItem::CATEGORIES)->map(fn ($label, $value) => ['value' => $value, 'label' => $label])->values(),
            'kinds' => StockMovement::KINDS,
            'showArchived' => $request->boolean('archives'),
            'alerts' => $this->stock->alerts(),
            'items' => $items->map(function (StockItem $i) use ($soon) {
                $next = $i->lots->first(fn (StockLot $l) => $l->expires_on !== null);

                return [
                    'id' => $i->id, 'name' => $i->name, 'category' => $i->category, 'unit' => $i->unit,
                    'alert_threshold' => $i->alert_threshold, 'quantity' => $i->quantity, 'active' => $i->active, 'notes' => $i->notes,
                    'next_expiry' => $next?->expires_on->toDateString(),
                    'state' => match (true) {
                        $i->lots->contains(fn (StockLot $l) => $l->isExpired()) => 'expired',
                        $i->alert_threshold > 0 && $i->quantity <= 0 => 'out',
                        $i->isLow() => 'low',
                        $next !== null && $next->expires_on->lte($soon) => 'expiring',
                        default => 'ok',
                    },
                ];
            }),
            'selected' => $selected ? [
                'id' => $selected->id,
                'lots' => $selected->lots->map(fn (StockLot $l) => [
                    'id' => $l->id, 'lot_number' => $l->lot_number, 'expires_on' => $l->expires_on?->toDateString(),
                    'received_on' => $l->received_on->toDateString(), 'quantity' => $l->quantity, 'expired' => $l->isExpired(),
                ]),
                'movements' => $selected->movements()->with(['user:id,name', 'lot:id,lot_number'])->orderByDesc('id')->limit(50)->get()
                    ->map(fn (StockMovement $m) => [
                        'id' => $m->id, 'kind' => $m->kind, 'quantity' => $m->quantity, 'reason' => $m->reason,
                        'lot' => $m->lot?->lot_number, 'user' => $m->user?->name, 'created_at' => $m->created_at->toIso8601String(),
                    ]),
            ] : null,
        ]);
    }

    public function store(Request $request)
    {
        $item = StockItem::create($this->validated($request));
        Audit::log('stock.item_create', $item);

        return redirect()->route('stock.index', ['article' => $item->id]);
    }

    public function update(Request $request, StockItem $item)
    {
        $item->update($this->validated($request, $item) + $request->validate(['active' => ['boolean']]));
        Audit::log('stock.item_update', $item);

        return back();
    }

    public function receive(Request $request, StockItem $item)
    {
        $data = $request->validate([
            'quantity' => ['required', 'integer', 'min:1', 'max:100000'],
            'lot_number' => ['nullable', 'string', 'max:60'],
            'expires_on' => ['nullable', 'date', 'after:today'],
            'reason' => ['nullable', 'string', 'max:255'],
        ], ['expires_on.after' => __('Ce produit est déjà périmé.')]);
        $this->stock->receive($item, $data['quantity'], $data['lot_number'] ?? null, $data['expires_on'] ?? null, $data['reason'] ?? null);

        return back();
    }

    public function use(Request $request, StockItem $item)
    {
        $data = $request->validate([
            'quantity' => ['required', 'integer', 'min:1', 'max:100000'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);
        $this->stock->use($item, $data['quantity'], $data['reason'] ?? null);

        return back();
    }

    public function adjust(Request $request, StockLot $lot)
    {
        $data = $request->validate([
            'quantity' => ['required', 'integer', 'min:0', 'max:100000'],
            'reason' => ['required', 'string', 'max:255'],
        ]);
        $this->stock->adjust($lot, $data['quantity'], $data['reason']);

        return back();
    }

    public function discard(Request $request, StockLot $lot)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']]);
        $this->stock->discard($lot, $data['reason']);

        return back();
    }

    private function validated(Request $request, ?StockItem $item = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('stock_items', 'name')->where('cabinet_id', app(CurrentCabinet::class)->id())->ignore($item?->id)],
            'category' => ['required', Rule::in(array_keys(StockItem::CATEGORIES))],
            'unit' => ['required', 'string', 'max:30'],
            'alert_threshold' => ['required', 'integer', 'min:0', 'max:100000'],
            'notes' => ['nullable', 'string', 'max:500'],
        ], ['name.unique' => __('Un article porte déjà ce nom.')]);
    }
}
