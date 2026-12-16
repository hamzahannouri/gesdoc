<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Patient;
use App\Support\CurrentCabinet;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

/** RG-SP-03: a cabinet never sees another cabinet's data (Eloquent scope + PostgreSQL RLS). */
class TenantIsolationTest extends TestCase
{
    use Builds, RefreshDatabase;

    public function test_patient_list_only_shows_the_current_cabinet(): void
    {
        $a = $this->makeCabinet('A');
        $b = $this->makeCabinet('B');
        $this->patient($a, ['last_name' => 'ALPHA']);
        $this->patient($b, ['last_name' => 'BRAVO']);
        $doctor = $this->member('titulaire', $a);

        $this->actingAs($doctor)->get('/patients')
            ->assertOk()
            ->assertSee('ALPHA')
            ->assertDontSee('BRAVO');
    }

    public function test_another_cabinets_record_returns_404(): void
    {
        $a = $this->makeCabinet('A');
        $b = $this->makeCabinet('B');
        $other = $this->patient($b);
        $doctor = $this->member('titulaire', $a);

        $this->actingAs($doctor)->get("/patients/{$other->id}")->assertNotFound();
        $this->actingAs($doctor)->put("/patients/{$other->id}", ['last_name' => 'X', 'first_name' => 'Y', 'sex' => 'M'])->assertNotFound();
    }

    public function test_cross_cabinet_write_is_refused(): void
    {
        $a = $this->makeCabinet('A');
        $b = $this->makeCabinet('B');

        $this->expectException(RuntimeException::class);
        $this->inCabinet($a, function () use ($b) {
            $p = new Patient(['last_name' => 'X', 'first_name' => 'Y', 'sex' => 'M']);
            $p->cabinet_id = $b->id;
            $p->file_number = '99999';
            $p->save();
        });
    }

    public function test_row_level_security_filters_raw_sql(): void
    {
        $this->requiresPostgres();
        $a = $this->makeCabinet('A');
        $b = $this->makeCabinet('B');
        $this->patient($a);
        $this->patient($b);

        $this->assertSame(2, (int) DB::selectOne('select count(*) as n from patients')->n);

        app(CurrentCabinet::class)->set($a);
        $rows = DB::select('select cabinet_id from patients');
        $this->assertCount(1, $rows);
        $this->assertSame($a->id, (int) $rows[0]->cabinet_id);

        try {
            DB::transaction(fn () => DB::insert("insert into patients (cabinet_id, file_number, last_name, first_name, sex, created_at, updated_at) values (?, '1', 'X', 'Y', 'M', now(), now())", [$b->id]));
            $this->fail('RLS should refuse a row for another cabinet.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('row-level security', $e->getMessage());
        }
    }
}
