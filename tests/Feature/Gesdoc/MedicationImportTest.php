<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Medication;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MedicationImportTest extends TestCase
{
    use RefreshDatabase;

    private function csv(string $content): string
    {
        $path = tempnam(sys_get_temp_dir(), 'med').'.csv';
        file_put_contents($path, $content);

        return $path;
    }

    public function test_imports_a_semicolon_list_and_updates_it_on_a_second_run(): void
    {
        $file = $this->csv("\xEF\xBB\xBFCODE;NOM;DCI1;DOSAGE1;UNITE_DOSAGE1;FORME;PRESENTATION;PPV;TAUX_REMBOURSEMENT;PRINCEPS_GENERIQUE\n"
            ."M001;TESTAMOL;PARACETAMOL;500;MG;COMPRIME;BOITE DE 16;12,50;70%;G\n"
            ."M002;TESTICILLINE;AMOXICILLINE;1;G;COMPRIME;BOITE DE 12;45,00;70;P\n"
            .";;;;;;;;;\n");

        $this->artisan('gesdoc:import-medications', ['file' => $file])->expectsOutputToContain('2 créés, 0 mis à jour, 1 ignorés')->assertSuccessful();

        $m = Medication::query()->where('code', 'M001')->firstOrFail();
        $this->assertSame('500 MG', $m->dosage);
        $this->assertSame(1250, $m->ppv_cents);
        $this->assertSame(70, $m->reimbursement_rate);
        $this->assertTrue($m->is_generic);
        $this->assertFalse(Medication::query()->where('code', 'M002')->value('is_generic'));

        file_put_contents($file, "CODE;NOM;PPV\nM001;TESTAMOL;13,00\n");
        $this->artisan('gesdoc:import-medications', ['file' => $file])->expectsOutputToContain('0 créés, 1 mis à jour')->assertSuccessful();
        $this->assertSame(1300, $m->fresh()->ppv_cents);
        $this->assertSame(1, Medication::query()->where('name', 'TESTAMOL')->count());
    }

    public function test_reads_windows_1252_comma_files_and_supports_dry_run(): void
    {
        $file = $this->csv(mb_convert_encoding("Nom,Forme,Présentation\nDoliprane,Comprimé effervescent,Boîte de 8\n", 'Windows-1252', 'UTF-8'));

        $this->artisan('gesdoc:import-medications', ['file' => $file, '--dry-run' => true])->expectsOutputToContain('Simulation : 1 créés')->assertSuccessful();
        $this->assertSame(0, Medication::query()->where('form', 'Comprimé effervescent')->count());

        $this->artisan('gesdoc:import-medications', ['file' => $file])->assertSuccessful();
        $this->assertSame('Boîte de 8', Medication::query()->where('form', 'Comprimé effervescent')->value('presentation'));
    }

    public function test_refuses_a_file_without_a_name_column(): void
    {
        $this->artisan('gesdoc:import-medications', ['file' => $this->csv("CODE;PPV\nM1;10\n")])->assertFailed();
        $this->artisan('gesdoc:import-medications', ['file' => '/nonexistent.csv'])->assertFailed();
    }
}
