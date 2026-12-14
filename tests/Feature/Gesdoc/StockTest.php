<?php

namespace Tests\Feature\Gesdoc;

use App\Models\StockItem;
use App\Models\StockLot;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Section 4.15 (SK-01): stock of consumables and vaccines. */
class StockTest extends TestCase
{
    use RefreshDatabase;

    private User $assistant;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-14 10:00');
        $this->assistant = $this->member('assistante');
        $this->actingAs($this->assistant);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function item(array $attributes = []): StockItem
    {
        $this->post('/stock', $attributes + ['name' => 'Vaccin grippe', 'category' => 'vaccin', 'unit' => 'dose', 'alert_threshold' => 5])->assertRedirect();

        return StockItem::query()->latest('id')->firstOrFail();
    }

    public function test_entries_and_exits_follow_the_lots_that_expire_first(): void
    {
        $item = $this->item();
        $this->post("/stock/{$item->id}/entree", ['quantity' => 10, 'lot_number' => 'B2', 'expires_on' => '2027-06-30'])->assertSessionHasNoErrors();
        $this->post("/stock/{$item->id}/entree", ['quantity' => 4, 'lot_number' => 'A1', 'expires_on' => '2027-01-31'])->assertSessionHasNoErrors();
        $this->post("/stock/{$item->id}/entree", ['quantity' => 2, 'lot_number' => 'A1', 'expires_on' => '2027-01-31'])->assertSessionHasNoErrors();
        $this->assertSame(2, StockLot::query()->count());
        $this->assertSame(16, $item->fresh()->quantity);

        $this->post("/stock/{$item->id}/sortie", ['quantity' => 8, 'reason' => 'Campagne'])->assertSessionHasNoErrors();
        $lots = StockLot::query()->pluck('quantity', 'lot_number');
        $this->assertSame(0, $lots['A1']);
        $this->assertSame(8, $lots['B2']);
        $this->assertSame(8, $item->fresh()->quantity);

        $this->post("/stock/{$item->id}/sortie", ['quantity' => 9])->assertSessionHasErrors('quantity');
        $this->assertSame(8, $item->fresh()->quantity);

        $this->assertSame([10, 4, 2, -6, -2], StockMovement::query()->orderBy('id')->pluck('quantity')->all());
        $this->assertSame($this->assistant->id, StockMovement::query()->first()->user_id);
    }

    public function test_expired_lots_are_never_used_and_can_be_discarded(): void
    {
        $item = $this->item();
        $this->post("/stock/{$item->id}/entree", ['quantity' => 3, 'lot_number' => 'OLD', 'expires_on' => '2026-12-20']);
        $this->post("/stock/{$item->id}/entree", ['quantity' => 2, 'lot_number' => 'NEW', 'expires_on' => '2027-12-20']);
        $this->post("/stock/{$item->id}/entree", ['quantity' => 2, 'expires_on' => '2026-12-01'])->assertSessionHasErrors('expires_on');

        Carbon::setTestNow('2026-12-21 10:00');
        $this->post("/stock/{$item->id}/sortie", ['quantity' => 3])->assertSessionHasErrors('quantity');
        $this->post("/stock/{$item->id}/sortie", ['quantity' => 2])->assertSessionHasNoErrors();
        $this->assertSame(0, StockLot::query()->where('lot_number', 'NEW')->value('quantity'));

        $page = $this->get('/stock')->assertOk();
        $this->assertSame(1, $page->viewData('page')['props']['alerts']['expired']);
        $this->assertSame('expired', $page->viewData('page')['props']['items'][0]['state']);

        $old = StockLot::query()->where('lot_number', 'OLD')->firstOrFail();
        $this->post("/stock/lots/{$old->id}/rebut", ['reason' => ''])->assertSessionHasErrors('reason');
        $this->post("/stock/lots/{$old->id}/rebut", ['reason' => 'Périmé'])->assertSessionHasNoErrors();
        $this->assertSame(0, $item->fresh()->quantity);
        $this->assertSame(-3, StockMovement::query()->where('kind', 'discard')->value('quantity'));
    }

    public function test_inventory_adjustment_and_alerts(): void
    {
        $item = $this->item(['name' => 'Gants M', 'category' => 'consommable', 'unit' => 'boîte', 'alert_threshold' => 3]);
        $this->post("/stock/{$item->id}/entree", ['quantity' => 6]);
        $lot = StockLot::query()->firstOrFail();

        $this->put("/stock/lots/{$lot->id}", ['quantity' => 2, 'reason' => 'Inventaire'])->assertSessionHasNoErrors();
        $this->assertSame(2, $item->fresh()->quantity);
        $this->assertSame(-4, StockMovement::query()->where('kind', 'adjust')->value('quantity'));

        $props = $this->get('/stock?article='.$item->id)->assertOk()->viewData('page')['props'];
        $this->assertSame(1, $props['alerts']['low']);
        $this->assertSame('low', $props['items'][0]['state']);
        $this->assertCount(2, $props['selected']['movements']);

        $this->get('/dashboard')->assertOk()->assertInertia(fn ($p) => $p->where('alerts', fn ($alerts) => collect($alerts)->contains('href', '/stock')));

        // An archived item no longer raises alerts.
        $this->put("/stock/{$item->id}", ['name' => 'Gants M', 'category' => 'consommable', 'unit' => 'boîte', 'alert_threshold' => 3, 'active' => false])->assertSessionHasNoErrors();
        $this->assertSame(0, $this->get('/stock')->viewData('page')['props']['alerts']['low']);
        $this->assertCount(0, $this->get('/stock')->viewData('page')['props']['items']);
        $this->assertCount(1, $this->get('/stock?archives=1')->viewData('page')['props']['items']);
    }

    public function test_names_are_unique_per_cabinet_and_stock_is_isolated(): void
    {
        $item = $this->item();
        $this->post('/stock', ['name' => 'Vaccin grippe', 'category' => 'vaccin', 'unit' => 'dose', 'alert_threshold' => 0])->assertSessionHasErrors('name');

        $other = $this->member('titulaire');
        $this->actingAs($other);
        $this->post('/stock', ['name' => 'Vaccin grippe', 'category' => 'vaccin', 'unit' => 'dose', 'alert_threshold' => 0])->assertSessionHasNoErrors();
        $this->post("/stock/{$item->id}/entree", ['quantity' => 5])->assertNotFound();
        $this->assertCount(1, $this->get('/stock')->viewData('page')['props']['items']);

        $this->actingAs($this->member('admin'));
        $this->get('/stock')->assertForbidden();
    }
}
