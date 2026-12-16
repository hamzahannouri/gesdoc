<?php

namespace Tests\Feature\Gesdoc;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** CO-08: voice dictation of consultation notes. */
class DictationTest extends TestCase
{
    use RefreshDatabase;

    private User $doctor;

    protected function setUp(): void
    {
        parent::setUp();
        config(['gesdoc.dictation.driver' => 'server', 'gesdoc.dictation.url' => 'https://stt.example.test/v1/audio/transcriptions', 'gesdoc.dictation.token' => 'secret-token']);
        $this->doctor = $this->member('titulaire');
        $this->doctor->currentCabinet->forceFill(['settings' => ['dictation_enabled' => true]])->save();
        $this->actingAs($this->doctor);
    }

    private function audio(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('dictee.webm', "\x1A\x45\xDF\xA3 fake webm")->mimeType('audio/webm');
    }

    public function test_server_dictation_returns_the_text_and_keeps_nothing(): void
    {
        Http::fake(['stt.example.test/*' => Http::response(['text' => '  Toux sèche depuis trois jours. '])]);

        $this->post('/dictee', ['audio' => $this->audio(), 'language' => 'fr'], ['Accept' => 'application/json'])
            ->assertOk()->assertExactJson(['text' => 'Toux sèche depuis trois jours.']);

        Http::assertSent(fn (ClientRequest $r) => $r->url() === 'https://stt.example.test/v1/audio/transcriptions'
            && $r->hasHeader('Authorization', 'Bearer secret-token') && $r->isMultipart());
        $log = AuditLog::query()->where('action', 'dictation.transcribe')->firstOrFail();
        $this->assertArrayNotHasKey('text', $log->meta);
    }

    public function test_server_errors_give_a_clear_message(): void
    {
        Http::fake(['stt.example.test/*' => Http::response('boom', 500)]);

        $this->post('/dictee', ['audio' => $this->audio(), 'language' => 'ar'], ['Accept' => 'application/json'])
            ->assertStatus(502)->assertJsonPath('message', "La dictée n'a pas pu être transcrite. Réessayez ou tapez le texte.");
    }

    public function test_dictation_is_off_unless_the_platform_and_the_cabinet_allow_it(): void
    {
        Http::fake();
        $this->get('/dashboard')->assertInertia(fn ($p) => $p->where('cabinet.dictation', 'server'));

        $this->doctor->currentCabinet->forceFill(['settings' => ['dictation_enabled' => false]])->save();
        $this->get('/dashboard')->assertInertia(fn ($p) => $p->where('cabinet.dictation', null));
        $this->post('/dictee', ['audio' => $this->audio(), 'language' => 'fr'])->assertNotFound();

        $this->doctor->currentCabinet->forceFill(['settings' => ['dictation_enabled' => true]])->save();
        config(['gesdoc.dictation.driver' => 'off']);
        $this->get('/dashboard')->assertInertia(fn ($p) => $p->where('cabinet.dictation', null));

        config(['gesdoc.dictation.driver' => 'browser']);
        $this->get('/dashboard')->assertInertia(fn ($p) => $p->where('cabinet.dictation', 'browser'));
        $this->post('/dictee', ['audio' => $this->audio(), 'language' => 'fr'])->assertNotFound();

        // The assistant does not write clinical notes.
        $this->actingAs($this->member('assistante', $this->doctor->currentCabinet));
        $this->get('/dashboard')->assertInertia(fn ($p) => $p->where('cabinet.dictation', null));
        $this->post('/dictee', ['audio' => $this->audio(), 'language' => 'fr'])->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_bad_audio_or_language_is_refused(): void
    {
        Http::fake();
        $this->post('/dictee', ['audio' => UploadedFile::fake()->create('note.pdf', 10, 'application/pdf'), 'language' => 'fr'], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('audio');
        $this->post('/dictee', ['audio' => $this->audio(), 'language' => 'en'], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('language');
        Http::assertNothingSent();
    }

    public function test_the_doctor_turns_dictation_on_in_the_settings(): void
    {
        $cabinet = $this->doctor->currentCabinet;
        $cabinet->forceFill(['settings' => []])->save();

        $this->put('/parametres/cabinet', ['name' => $cabinet->name, 'locale' => 'fr', 'settings' => ['dictation_enabled' => true]])->assertRedirect();

        $this->assertTrue((bool) $cabinet->fresh()->setting('dictation_enabled'));
    }
}
