<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Expense;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExpenseTest extends TestCase
{
    use Builds, RefreshDatabase;

    public function test_titulaire_records_expenses_and_sees_the_month_result(): void
    {
        $cabinet = $this->makeCabinet();
        $doctor = $this->member('titulaire', $cabinet);
        $month = now('Africa/Casablanca')->format('Y-m');

        $this->actingAs($doctor)->post('/depenses', [
            'spent_on' => now('Africa/Casablanca')->toDateString(), 'category' => 'loyer', 'label' => 'Loyer', 'amount_cents' => 500000,
        ])->assertSessionHasNoErrors();
        $this->actingAs($doctor)->post('/depenses', ['spent_on' => now()->toDateString(), 'category' => 'inconnue', 'label' => 'X', 'amount_cents' => 100])
            ->assertSessionHasErrors('category');

        $this->actingAs($doctor)->get("/depenses?mois={$month}")->assertOk()
            ->assertInertia(fn ($page) => $page->component('expenses/index')
                ->where('summary.expenses_cents', 500000)
                ->where('summary.net_cents', -500000)
                ->has('expenses', 1));

        $csv = $this->actingAs($doctor)->get("/depenses/export?mois={$month}")->assertOk()->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString('Dépense;', $csv);
        $this->assertStringContainsString('-5000,00', $csv);
    }

    public function test_only_titulaire_and_admin_manage_expenses_and_only_their_cabinet(): void
    {
        $cabinet = $this->makeCabinet();
        $this->actingAs($this->member('assistante', $cabinet))->get('/depenses')->assertForbidden();
        $this->actingAs($this->member('collaborateur', $cabinet))->get('/depenses')->assertForbidden();
        $this->actingAs($this->member('admin', $cabinet))->get('/depenses')->assertOk();

        $other = $this->makeCabinet();
        $foreign = $this->inCabinet($other, fn () => Expense::create(['spent_on' => now()->toDateString(), 'category' => 'loyer', 'label' => 'Loyer', 'amount_cents' => 1, 'created_by' => $this->member('titulaire', $other)->id]));
        $this->actingAs($this->member('titulaire', $cabinet))->delete("/depenses/{$foreign->id}")->assertNotFound();
    }
}
