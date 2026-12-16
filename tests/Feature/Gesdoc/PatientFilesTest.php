<?php

namespace Tests\Feature\Gesdoc;

use App\Models\LabResult;
use App\Models\LabTest;
use App\Models\PatientFile;
use App\Services\FileScanner;
use App\Services\VirusFoundException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Section 4.10: scanned documents, viewer links and lab results. */
class PatientFilesTest extends TestCase
{
    use Builds, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function pdf(string $name = 'bilan.pdf', string $body = "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, $body)->mimeType('application/pdf');
    }

    private function test(string $code): LabTest
    {
        return LabTest::withoutGlobalScopes()->whereNull('cabinet_id')->where('code', $code)->firstOrFail();
    }

    public function test_upload_is_stored_encrypted_and_served_by_a_short_signed_link(): void
    {
        $cabinet = $this->makeCabinet();
        $assistant = $this->member('assistante', $cabinet);
        $doctor = $this->member('titulaire', $cabinet);
        $patient = $this->patient($cabinet);
        $body = "%PDF-1.4\nGLYCEMIE 1.32\n%%EOF";

        $this->actingAs($assistant)->post("/patients/{$patient->id}/fichiers", [
            'file' => $this->pdf('bilan.pdf', $body), 'category' => 'biologie', 'title' => '', 'document_date' => '2026-12-01',
        ])->assertSessionHasNoErrors();

        $file = $this->inCabinet($cabinet, fn () => PatientFile::query()->firstOrFail());
        $this->assertSame('bilan', $file->title);
        $this->assertSame('not_scanned', $file->scan_status);
        $this->assertSame(hash('sha256', $body), $file->sha256);
        // Encrypted at rest, outside the public disk.
        $stored = Storage::disk('local')->get($file->path);
        $this->assertStringNotContainsString('GLYCEMIE', $stored);

        // The assistant scans documents but does not open them.
        $this->actingAs($assistant)->get("/fichiers/{$file->id}/lien")->assertForbidden();

        $link = $this->actingAs($doctor)->getJson("/fichiers/{$file->id}/lien")->assertOk()->json();
        $this->assertTrue($link['viewable']);
        $response = $this->actingAs($doctor)->get($link['url'])->assertOk();
        $this->assertSame($body, $response->getContent());
        $this->assertStringContainsString('inline', $response->headers->get('Content-Disposition'));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertStringContainsString('attachment', $this->actingAs($doctor)->get($link['download'])->headers->get('Content-Disposition'));

        // Unsigned, tampered or expired links are refused.
        $this->actingAs($doctor)->get("/fichiers/{$file->id}/contenu")->assertForbidden();
        $this->actingAs($doctor)->get($link['url'].'x')->assertForbidden();
        Carbon::setTestNow(now()->addMinutes(6));
        $this->actingAs($doctor)->get($link['url'])->assertForbidden();
        Carbon::setTestNow();
    }

    public function test_formats_size_quota_and_antivirus(): void
    {
        $cabinet = $this->makeCabinet();
        $doctor = $this->member('titulaire', $cabinet);
        $patient = $this->patient($cabinet);
        $base = ['category' => 'courrier', 'document_date' => '2026-12-01'];

        $exe = UploadedFile::fake()->createWithContent('x.exe', "MZ\x90\x00binary")->mimeType('application/x-msdownload');
        $this->actingAs($doctor)->post("/patients/{$patient->id}/fichiers", $base + ['file' => $exe])->assertSessionHasErrors('file');
        $big = UploadedFile::fake()->create('big.pdf', 20481, 'application/pdf');
        $this->actingAs($doctor)->post("/patients/{$patient->id}/fichiers", $base + ['file' => $big])->assertSessionHasErrors('file');

        $cabinet->update(['settings' => ['storage_quota_mb' => 0]]);
        $this->actingAs($doctor)->post("/patients/{$patient->id}/fichiers", $base + ['file' => $this->pdf()])->assertSessionHasErrors('file');
        $cabinet->update(['settings' => []]);

        $this->app->instance(FileScanner::class, new class extends FileScanner
        {
            public function scan(string $contents): string
            {
                throw new VirusFoundException('Ce fichier contient un virus et a été refusé.');
            }
        });
        $this->actingAs($doctor)->post("/patients/{$patient->id}/fichiers", $base + ['file' => $this->pdf()])->assertSessionHasErrors('file');
        $this->assertSame(0, $this->inCabinet($cabinet, fn () => PatientFile::query()->count()));
        Storage::disk('local')->assertDirectoryEmpty('/');
    }

    public function test_other_cabinet_cannot_reach_a_file_even_with_a_signed_link(): void
    {
        $a = $this->makeCabinet();
        $b = $this->makeCabinet();
        $doctorA = $this->member('titulaire', $a);
        $doctorB = $this->member('titulaire', $b);
        $patient = $this->patient($a);
        $this->actingAs($doctorA)->post("/patients/{$patient->id}/fichiers", ['file' => $this->pdf(), 'category' => 'imagerie', 'document_date' => '2026-12-01'])->assertSessionHasNoErrors();
        $file = $this->inCabinet($a, fn () => PatientFile::query()->firstOrFail());
        $url = $this->inCabinet($a, fn () => $file->signedUrl());

        $this->actingAs($doctorB)->get("/fichiers/{$file->id}/lien")->assertNotFound();
        $this->actingAs($doctorB)->get($url)->assertNotFound();
        $this->actingAs($doctorB)->delete("/fichiers/{$file->id}")->assertNotFound();
        $this->actingAs($doctorB)->post("/patients/{$patient->id}/fichiers", ['file' => $this->pdf(), 'category' => 'imagerie', 'document_date' => '2026-12-01'])->assertNotFound();
    }

    public function test_only_a_doctor_removes_a_file_and_it_stays_recoverable(): void
    {
        $cabinet = $this->makeCabinet();
        $doctor = $this->member('titulaire', $cabinet);
        $assistant = $this->member('assistante', $cabinet);
        $patient = $this->patient($cabinet);
        $this->actingAs($assistant)->post("/patients/{$patient->id}/fichiers", ['file' => $this->pdf(), 'category' => 'autre', 'document_date' => '2026-12-01']);
        $file = $this->inCabinet($cabinet, fn () => PatientFile::query()->firstOrFail());

        $this->actingAs($assistant)->put("/fichiers/{$file->id}", ['category' => 'courrier', 'title' => 'Lettre du cardiologue', 'document_date' => '2026-11-30'])->assertSessionHasNoErrors();
        $this->assertSame('Lettre du cardiologue', $file->fresh()->title);

        $this->actingAs($assistant)->delete("/fichiers/{$file->id}")->assertForbidden();
        $this->actingAs($doctor)->delete("/fichiers/{$file->id}")->assertRedirect();
        $this->assertSoftDeleted('patient_files', ['id' => $file->id]);
    }

    public function test_lab_results_convert_units_flag_ranges_and_keep_corrections(): void
    {
        $cabinet = $this->makeCabinet();
        $doctor = $this->member('titulaire', $cabinet);
        $assistant = $this->member('assistante', $cabinet);
        $patient = $this->patient($cabinet, ['sex' => 'M', 'birth_date' => '1960-05-01']);
        $gaj = $this->test('GAJ');
        $hb = $this->test('HB');

        // The assistant enters a whole report at once, in the lab's own units.
        $this->actingAs($assistant)->post("/patients/{$patient->id}/analyses", [
            'sampled_on' => '2026-12-01',
            'values' => [
                ['lab_test_id' => $gaj->id, 'value' => 7.0, 'unit' => 'mmol/L'],
                ['lab_test_id' => $hb->id, 'value' => 145, 'unit' => 'g/L'],
            ],
        ])->assertSessionHasNoErrors();
        $glucose = $this->inCabinet($cabinet, fn () => LabResult::query()->where('lab_test_id', $gaj->id)->firstOrFail());
        $this->assertEqualsWithDelta(1.26, $glucose->value_ref, 0.0001);
        $this->assertSame(7.0, $glucose->value);
        $this->assertSame('mmol/L', $glucose->unit);
        $this->assertSame($assistant->id, $glucose->entered_by);

        // A unit the test does not know is refused.
        $this->actingAs($assistant)->post("/patients/{$patient->id}/analyses", [
            'sampled_on' => '2026-12-01', 'values' => [['lab_test_id' => $gaj->id, 'value' => 1, 'unit' => 'mg/dL']],
        ])->assertSessionHasErrors('values.0.unit');

        // DO-07: key results with their flag against the man's normal values.
        $page = $this->actingAs($doctor)->get("/patients/{$patient->id}")->assertOk();
        $key = collect($page->viewData('page')['props']['keyResults'])->keyBy('code');
        $this->assertSame('high', $key['GAJ']['flag']);
        $this->assertNull($key['HB']['flag']);
        // The assistant's page has no results or targets.
        $assistantProps = $this->actingAs($assistant)->get("/patients/{$patient->id}")->viewData('page')['props'];
        $this->assertArrayNotHasKey('labResults', $assistantProps);
        $this->assertArrayHasKey('labTests', $assistantProps);

        // RG-DO-04: a correction keeps the old value, its author and the reason.
        $this->actingAs($assistant)->put("/analyses/{$glucose->id}", ['value' => 1.1, 'unit' => 'g/L', 'sampled_on' => '2026-12-01', 'reason' => 'x'])->assertForbidden();
        $this->actingAs($doctor)->put("/analyses/{$glucose->id}", ['value' => 1.05, 'unit' => 'g/L', 'sampled_on' => '2026-12-01', 'reason' => 'Erreur de saisie'])->assertSessionHasNoErrors();
        $glucose->refresh();
        $this->assertSame(1.05, $glucose->value_ref);
        $this->assertSame(7.0, (float) $glucose->history[0]['value']);
        $this->assertSame('Erreur de saisie', $glucose->history[0]['reason']);

        // DO-06: the doctor's objective for this patient.
        $this->actingAs($doctor)->post("/patients/{$patient->id}/objectifs", ['lab_test_id' => $gaj->id, 'low' => 0.8, 'high' => 1.3])->assertSessionHasNoErrors();
        $tests = collect($this->actingAs($doctor)->get("/patients/{$patient->id}")->viewData('page')['props']['labTests'])->keyBy('code');
        $this->assertEquals(['low' => 0.8, 'high' => 1.3], $tests['GAJ']['target']);
        $this->assertEquals(['low' => 13.0, 'high' => 17.0], $tests['HB']['range']);
    }

    public function test_lab_results_stay_inside_their_cabinet_and_attach_only_own_documents(): void
    {
        $a = $this->makeCabinet();
        $b = $this->makeCabinet();
        $doctorA = $this->member('titulaire', $a);
        $doctorB = $this->member('titulaire', $b);
        $patientA = $this->patient($a);
        $patientB = $this->patient($b);
        $this->actingAs($doctorB)->post("/patients/{$patientB->id}/fichiers", ['file' => $this->pdf(), 'category' => 'biologie', 'document_date' => '2026-12-01']);
        $fileB = $this->inCabinet($b, fn () => PatientFile::query()->firstOrFail());
        $gaj = $this->test('GAJ');

        $this->actingAs($doctorA)->post("/patients/{$patientA->id}/analyses", [
            'sampled_on' => '2026-12-01', 'patient_file_id' => $fileB->id, 'values' => [['lab_test_id' => $gaj->id, 'value' => 1, 'unit' => 'g/L']],
        ])->assertStatus(422);
        $this->actingAs($doctorA)->post("/patients/{$patientB->id}/analyses", [
            'sampled_on' => '2026-12-01', 'values' => [['lab_test_id' => $gaj->id, 'value' => 1, 'unit' => 'g/L']],
        ])->assertNotFound();
        $this->assertSame(0, LabResult::withoutGlobalScopes()->count());
    }

    public function test_doctor_adds_a_cabinet_test_that_other_cabinets_do_not_see(): void
    {
        $a = $this->makeCabinet();
        $b = $this->makeCabinet();
        $doctorA = $this->member('titulaire', $a);
        $doctorB = $this->member('titulaire', $b);
        $admin = $this->member('admin', $a);

        $payload = ['code' => 'VITD', 'name' => 'Vitamine D', 'unit' => 'ng/mL', 'decimals' => 0, 'low' => 30, 'high' => 100, 'key' => true, 'active' => true];
        $this->actingAs($admin)->post('/parametres/analyses', $payload)->assertForbidden();
        $this->actingAs($doctorA)->post('/parametres/analyses', $payload)->assertSessionHasNoErrors();
        // A code that already exists in the shared catalog is refused.
        $this->actingAs($doctorA)->post('/parametres/analyses', ['code' => 'GAJ'] + $payload)->assertSessionHasErrors('code');

        $codesA = collect($this->actingAs($doctorA)->get('/parametres/analyses')->assertOk()->viewData('page')['props']['labTests'])->pluck('code');
        $codesB = collect($this->actingAs($doctorB)->get('/parametres/analyses')->assertOk()->viewData('page')['props']['labTests'])->pluck('code');
        $this->assertContains('VITD', $codesA);
        $this->assertNotContains('VITD', $codesB);
        $this->assertContains('GAJ', $codesB);

        $vitd = LabTest::withoutGlobalScopes()->where('code', 'VITD')->firstOrFail();
        $patientB = $this->patient($b);
        $this->actingAs($doctorB)->post("/patients/{$patientB->id}/analyses", [
            'sampled_on' => '2026-12-01', 'values' => [['lab_test_id' => $vitd->id, 'value' => 20, 'unit' => 'ng/mL']],
        ])->assertSessionHasErrors('values.0.lab_test_id');
    }
}
