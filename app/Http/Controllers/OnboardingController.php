<?php

namespace App\Http\Controllers;

use App\Models\Act;
use App\Models\DoctorSchedule;
use App\Services\Audit;
use App\Services\Saas\PatientImporter;
use App\Support\CurrentCabinet;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use RuntimeException;

/** SP-02: identity, hours, tariffs and the patient list, so the cabinet works the same day. */
class OnboardingController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    public function show()
    {
        $cabinet = $this->current->cabinet();
        $doctor = $cabinet->doctors()->where('memberships.role', 'titulaire')->first() ?? auth()->user();

        return Inertia::render('onboarding/index', [
            'cabinet' => $cabinet->only(['name', 'specialty', 'address', 'city', 'phone', 'email', 'inpe', 'ordre_number', 'ice', 'tax_id', 'locale']),
            'doctor' => ['id' => $doctor->id, 'name' => $doctor->displayName()],
            'slots' => DoctorSchedule::query()->where('doctor_id', $doctor->id)->orderBy('weekday')->orderBy('starts_at')
                ->get(['weekday', 'starts_at', 'ends_at'])
                ->map(fn ($s) => ['weekday' => $s->weekday, 'starts_at' => substr($s->starts_at, 0, 5), 'ends_at' => substr($s->ends_at, 0, 5)]),
            'acts' => Act::query()->where('active', true)->orderBy('kind')->orderBy('code')->get(['id', 'code', 'label', 'kind', 'key_letter', 'coefficient', 'price_cents', 'min_price_cents', 'max_price_cents', 'active']),
            'fields' => PatientImporter::FIELDS,
            'onboarded' => $cabinet->onboarded_at !== null,
        ]);
    }

    public function identity(Request $request)
    {
        $cabinet = $this->current->cabinet();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'specialty' => ['required', 'string', 'max:100'],
            'address' => ['required', 'string', 'max:255'],
            'city' => ['required', 'string', 'max:100'],
            'phone' => ['required', 'string', 'max:30'],
            'email' => ['nullable', 'email'],
            'inpe' => ['nullable', 'string', 'max:30'],
            'ordre_number' => ['nullable', 'string', 'max:30'],
            'ice' => ['nullable', 'string', 'max:30'],
            'tax_id' => ['nullable', 'string', 'max:30'],
            'locale' => ['required', Rule::in(['fr', 'ar'])],
        ]);
        $cabinet->update($data);
        Audit::log('onboarding.identity', $cabinet, ['fields' => array_keys($data)]);

        return back();
    }

    /** Reads the file and proposes which column goes where. Rows wait 30 minutes, encrypted. */
    public function preview(Request $request, PatientImporter $importer)
    {
        $request->validate(['file' => ['required', 'file', 'max:10240']]);
        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension());
        if (! in_array($ext, ['csv', 'txt', 'xlsx'], true)) {
            throw ValidationException::withMessages(['file' => __('Choisissez un fichier Excel (.xlsx) ou CSV. Un ancien fichier .xls s\'enregistre en .xlsx depuis Excel.')]);
        }
        try {
            $rows = $importer->read($file->getRealPath(), $ext);
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages(['file' => $e->getMessage() ?: __('Ce fichier est illisible.')]);
        }
        $headers = array_map('strval', $rows[0]);
        $token = Str::random(32);
        Cache::put($this->cacheKey($token), Crypt::encryptString(json_encode(array_slice($rows, 1))), now()->addMinutes(30));

        return response()->json([
            'token' => $token,
            'headers' => $headers,
            'sample' => array_slice($rows, 1, 5),
            'rows' => count($rows) - 1,
            'mapping' => $importer->guess($headers),
        ]);
    }

    public function import(Request $request, PatientImporter $importer)
    {
        $data = $request->validate([
            'token' => ['required', 'string', 'size:32'],
            'mapping' => ['required', 'array'],
            'mapping.*' => ['nullable', 'integer', 'min:0', 'max:200'],
        ]);
        $mapping = collect($data['mapping'])->only(PatientImporter::FIELDS)->all();
        if (! isset($mapping['last_name'], $mapping['first_name'], $mapping['sex'])) {
            throw ValidationException::withMessages(['mapping' => __('Indiquez au moins les colonnes du nom, du prénom et du sexe.')]);
        }
        $stored = Cache::pull($this->cacheKey($data['token']));
        if (! $stored) {
            throw ValidationException::withMessages(['mapping' => __('Le fichier n\'est plus en mémoire : choisissez-le de nouveau.')]);
        }

        return response()->json($importer->import(json_decode(Crypt::decryptString($stored), true), $mapping));
    }

    public function finish()
    {
        $cabinet = $this->current->cabinet();
        $cabinet->forceFill(['onboarded_at' => now()])->save();
        Audit::log('onboarding.finish', $cabinet);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Votre cabinet est prêt.')]);

        return redirect()->route('dashboard');
    }

    private function cacheKey(string $token): string
    {
        return 'patient-import:'.$this->current->id().':'.auth()->id().':'.$token;
    }
}
