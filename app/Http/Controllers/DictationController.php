<?php

namespace App\Http\Controllers;

use App\Services\Audit;
use App\Support\CurrentCabinet;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;

/**
 * CO-08: voice dictation of consultation notes. With the "server" driver the recording goes to the
 * transcription server configured by the platform; GesDoc keeps neither the audio nor the text.
 */
class DictationController extends Controller
{
    /** The dictation mode the current user may use: "browser", "server" or null. */
    public static function mode(CurrentCabinet $current): ?string
    {
        $driver = config('gesdoc.dictation.driver');
        if (! in_array($driver, ['browser', 'server'], true) || ($driver === 'server' && ! config('gesdoc.dictation.url'))) {
            return null;
        }
        if (! $current->cabinet()?->setting('dictation_enabled') || ! $current->can('clinical.write')) {
            return null;
        }

        return $driver;
    }

    public function transcribe(Request $request, CurrentCabinet $current)
    {
        abort_unless(self::mode($current) === 'server', 404);
        $data = $request->validate([
            'audio' => ['required', 'file', 'max:10240', 'mimetypes:audio/webm,video/webm,audio/ogg,audio/mp4,audio/mpeg,audio/wav,audio/x-wav'],
            'language' => ['required', Rule::in(['fr', 'ar'])],
        ]);
        $audio = $data['audio'];

        try {
            $response = Http::timeout(config('gesdoc.dictation.timeout'))
                ->when(config('gesdoc.dictation.token'), fn ($http, $token) => $http->withToken($token))
                ->attach('file', $audio->get(), 'dictee.'.($audio->guessExtension() ?: 'webm'))
                ->post(config('gesdoc.dictation.url'), [
                    'model' => config('gesdoc.dictation.model'),
                    'language' => $data['language'],
                    'response_format' => 'json',
                ]);
        } catch (ConnectionException) {
            $response = null;
        }

        if (! $response?->successful() || ! is_string($response->json('text'))) {
            Log::warning('Dictation server error', ['status' => $response?->status()]);

            return response()->json(['message' => __('La dictée n\'a pas pu être transcrite. Réessayez ou tapez le texte.')], 502);
        }

        Audit::log('dictation.transcribe', null, ['bytes' => $audio->getSize(), 'language' => $data['language']]);

        return response()->json(['text' => trim($response->json('text'))]);
    }
}
