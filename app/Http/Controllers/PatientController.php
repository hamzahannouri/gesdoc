<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\Appointment;
use App\Models\Consultation;
use App\Models\InsuranceOrganism;
use App\Models\MedicalHistory;
use App\Models\Patient;
use App\Models\PatientFile;
use App\Services\Audit;
use App\Services\Sequence;
use App\Support\CurrentCabinet;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** 4.3 Patient record (E-05, E-06). */
class PatientController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    public function index(Request $request)
    {
        $patients = $this->visible(Patient::query())
            ->when(! $request->boolean('archived'), fn ($q) => $q->active())
            ->search($request->query('q'))
            ->orderBy('last_name')->orderBy('first_name')
            ->paginate(25)->withQueryString()
            ->through(fn (Patient $p) => $this->summary($p));

        return Inertia::render('patients/index', [
            'patients' => $patients,
            'filters' => ['q' => $request->query('q', ''), 'archived' => $request->boolean('archived')],
        ]);
    }

    /** Quick search used by the appointment form and the global search bar. */
    public function search(Request $request)
    {
        $term = (string) $request->query('q', '');
        if (mb_strlen(trim($term)) < 2) {
            return response()->json([]);
        }

        return response()->json(
            $this->visible(Patient::query())->active()->search($term)
                ->orderBy('last_name')->limit(10)->get()
                ->map(fn (Patient $p) => $this->summary($p) + ['no_show_count' => $p->noShowCount((int) $this->current->cabinet()->setting('no_show_window_months', 12))])
        );
    }

    public function show(Patient $patient)
    {
        $this->authorizeVisible($patient);
        Audit::log('patient.view', $patient);

        $clinical = $this->current->can('clinical.read');
        $tz = $this->current->cabinet()->timezone;

        $appointments = $patient->appointments()->with(['doctor:id,name,title', 'type:id,name,color'])
            ->orderByDesc('starts_at')->limit(30)->get()
            ->map(fn (Appointment $a) => AgendaController::serialize($a));

        $data = [
            'patient' => [...$patient->toArray(), 'no_show_count' => $patient->noShowCount((int) $this->current->cabinet()->setting('no_show_window_months', 12)), 'is_minor' => $patient->isMinor()],
            'appointments' => $appointments,
            'balanceCents' => $this->current->can('billing.read') ? $patient->balanceCents() : null,
            'invoices' => $this->current->can('billing.read')
                ? $patient->invoices()->latest()->limit(20)->get(['id', 'number', 'total_cents', 'status', 'created_at'])
                : [],
            'clinical' => $clinical,
            'historyTypes' => MedicalHistory::TYPES,
            'noShowThreshold' => (int) $this->current->cabinet()->setting('no_show_threshold', 3),
        ];

        if ($clinical) {
            $data['history'] = $patient->history()->orderBy('type')->orderByDesc('date')->get()
                ->map(fn (MedicalHistory $h) => $h->only(['id', 'type', 'label', 'icd10', 'note', 'active']) + ['date' => $h->date?->toDateString()]);
            $data['consultations'] = $patient->consultations()->with('doctor:id,name,title')
                ->orderByDesc('started_at')->limit(50)->get()
                ->map(fn ($c) => [
                    'id' => $c->id,
                    'status' => $c->status,
                    'started_at' => $c->started_at->toIso8601String(),
                    'doctor' => $c->doctor?->displayName(),
                    'reason' => $c->reason,
                    'diagnosis' => $c->diagnosis,
                    'vitals' => collect(Consultation::VITALS)->mapWithKeys(fn ($k) => [$k => $c->{$k}])->put('bmi', $c->bmi),
                ]);
            $data['prescriptions'] = $patient->prescriptions()->where('status', '!=', 'draft')->orderByDesc('issued_at')->limit(50)
                ->get(['id', 'number', 'type', 'status', 'issued_at']);
            $data['documents'] = $patient->documents()->orderByDesc('issued_at')->limit(50)
                ->get(['id', 'number', 'type', 'title', 'issued_at']);
            // Lab results curve (CO-10 light): vitals over time for charts.
            $data['vitalsSeries'] = $patient->consultations()->orderBy('started_at')
                ->get(['started_at', 'weight', 'bp_systolic', 'bp_diastolic', 'glycemia', 'bmi'])
                ->map(fn ($c) => ['date' => local_dt($c->started_at, 'Y-m-d', $tz)] + $c->only(['weight', 'bp_systolic', 'bp_diastolic', 'glycemia', 'bmi']));
        }

        // 4.10: the assistant scans documents and enters values; only clinical roles open them.
        if ($clinical || $this->current->can('documents.upload')) {
            $data['files'] = $patient->files()->with('uploader:id,name')->orderByDesc('document_date')->orderByDesc('id')->get()
                ->map(fn (PatientFile $f) => [
                    'id' => $f->id, 'category' => $f->category, 'title' => $f->title, 'document_date' => $f->document_date->toDateString(),
                    'mime' => $f->mime, 'size' => $f->size, 'scan_status' => $f->scan_status, 'uploaded_by' => $f->uploader?->name,
                ]);
            $data['fileCategories'] = PatientFile::CATEGORIES;
            $lab = LabController::patientData($patient);
            $data['labTests'] = $clinical ? $lab['labTests'] : $lab['labTests']->map(fn ($t) => [...$t, 'target' => null]);
            if ($clinical) {
                $data['labResults'] = $lab['labResults'];
                $data['keyResults'] = LabController::latestKey($patient);
            }
        }

        return Inertia::render('patients/show', $data);
    }

    public function create(Request $request)
    {
        return Inertia::render('patients/form', ['patient' => null, 'prefill' => $request->only(['last_name', 'first_name', 'phone']), 'organisms' => InsuranceOrganism::options()]);
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);

        $patient = DB::transaction(function () use ($data) {
            $patient = new Patient($data);
            $patient->file_number = Sequence::nextFormatted(app(CurrentCabinet::class)->id(), 'patient', '', 5);
            $patient->save();

            return $patient;
        });
        Audit::log('patient.create', $patient);

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['patient' => $this->summary($patient)], 201);
        }
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Patient créé (dossier :n).', ['n' => $patient->file_number])]);

        return redirect()->route('patients.show', $patient);
    }

    /** RG-DP-02: duplicate detection on name + birth date, phone or CIN. */
    public function duplicates(Request $request)
    {
        $data = $request->validate([
            'last_name' => ['nullable', 'string'],
            'first_name' => ['nullable', 'string'],
            'birth_date' => ['nullable', 'date'],
            'phone' => ['nullable', 'string'],
            'cin' => ['nullable', 'string'],
            'ignore_id' => ['nullable', 'integer'],
        ]);

        $phone = Patient::normalizePhone($data['phone'] ?? null);
        $q = Patient::query()->where(function (Builder $w) use ($data, $phone) {
            if (! empty($data['last_name']) && ! empty($data['first_name'])) {
                $w->orWhere(function (Builder $n) use ($data) {
                    $n->whereRaw('lower(last_name) = ?', [mb_strtolower(trim($data['last_name']))])
                        ->whereRaw('lower(first_name) = ?', [mb_strtolower(trim($data['first_name']))]);
                    if (! empty($data['birth_date'])) {
                        $n->whereDate('birth_date', $data['birth_date']);
                    }
                });
            }
            if ($phone) {
                $w->orWhere('phone', $phone);
            }
            if (! empty($data['cin'])) {
                $w->orWhereRaw('upper(cin) = ?', [mb_strtoupper(trim($data['cin']))]);
            }
            $w->orWhereRaw('1 = 0');
        })->when($data['ignore_id'] ?? null, fn ($q, $id) => $q->where('id', '!=', $id));

        return response()->json($q->limit(5)->get()->map(fn (Patient $p) => $this->summary($p)));
    }

    public function edit(Patient $patient)
    {
        $this->authorizeVisible($patient);

        return Inertia::render('patients/form', ['patient' => $patient->toArray(), 'prefill' => [], 'organisms' => InsuranceOrganism::options()]);
    }

    public function update(Request $request, Patient $patient)
    {
        $this->authorizeVisible($patient);
        $data = $this->validated($request, $patient);
        $patient->fill($data);
        $changed = array_keys($patient->getDirty());
        $patient->save();
        Audit::log('patient.update', $patient, ['fields' => $changed]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Dossier mis à jour.')]);

        return redirect()->route('patients.show', $patient);
    }

    /** RG-DP-06: a patient is archived, never deleted. */
    public function archive(Patient $patient)
    {
        $this->authorizeVisible($patient);
        $patient->update(['archived_at' => $patient->archived_at ? null : now()]);
        Audit::log($patient->archived_at ? 'patient.archive' : 'patient.unarchive', $patient);
        Inertia::flash('toast', ['type' => 'success', 'message' => $patient->archived_at ? __('Patient archivé.') : __('Patient réactivé.')]);

        return back();
    }

    /** DP-08: full record export (printable, the browser saves it as PDF). */
    public function export(Patient $patient)
    {
        $this->authorizeVisible($patient);
        Audit::log('patient.export', $patient);

        $patient->load([
            'history',
            'consultations' => fn ($q) => $q->orderBy('started_at')->with(['doctor', 'acts', 'addenda']),
            'prescriptions' => fn ($q) => $q->where('status', 'issued')->with('lines')->orderBy('issued_at'),
            'documents' => fn ($q) => $q->orderBy('issued_at'),
        ]);

        return view('print.patient-export', [
            'cabinet' => $this->current->cabinet(),
            'patient' => $patient,
            'locale' => app()->getLocale(),
        ]);
    }

    /** AM-01: the organism comes from the reference list; the coverage type follows it. */
    private function coverage(array $data): array
    {
        if (($data['coverage_type'] ?? 'none') === 'none') {
            return ['insurance_organism_id' => null, 'coverage_organism' => null, 'coverage_number' => null] + $data;
        }
        $organism = ! empty($data['insurance_organism_id']) ? InsuranceOrganism::query()->find($data['insurance_organism_id']) : null;
        if (! $organism) {
            $code = ['amo_cnss' => 'CNSS', 'cnops' => 'CNOPS', 'mutuelle' => 'MUTUELLE', 'assurance' => 'ASSURANCE'][$data['coverage_type']] ?? null;
            $organism = $code ? InsuranceOrganism::query()->where('code', $code)->first() : null;
        }
        $data['insurance_organism_id'] = $organism?->id;
        if ($organism && in_array($organism->code, array_keys(InsuranceOrganism::COVERAGE_TYPES), true)) {
            $data['coverage_type'] = $organism->coverageType();
        } elseif ($organism && $organism->kind !== 'amo') {
            $data['coverage_type'] = $organism->kind;
        }

        return $data;
    }

    private function validated(Request $request, ?Patient $patient = null): array
    {
        $data = $request->validate([
            'last_name' => ['required', 'string', 'max:100'],
            'first_name' => ['required', 'string', 'max:100'],
            'last_name_ar' => ['nullable', 'string', 'max:100'],
            'first_name_ar' => ['nullable', 'string', 'max:100'],
            'sex' => ['required', Rule::in(['M', 'F'])],
            'birth_date' => ['nullable', 'date', 'before_or_equal:today', 'after:1900-01-01'],
            'cin' => ['nullable', 'string', 'max:20'],
            'passport' => ['nullable', 'string', 'max:30'],
            'phone' => ['nullable', 'string', 'max:30', 'regex:/^[+0-9 ().-]{8,}$/'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:100'],
            'profession' => ['nullable', 'string', 'max:100'],
            'emergency_contact_name' => ['nullable', 'string', 'max:100'],
            'emergency_contact_phone' => ['nullable', 'string', 'max:30'],
            'guardian_name' => ['nullable', 'string', 'max:100'],
            'guardian_relation' => ['nullable', 'string', 'max:50'],
            'guardian_phone' => ['nullable', 'string', 'max:30'],
            'coverage_type' => ['required', Rule::in(['none', 'amo_cnss', 'cnops', 'mutuelle', 'assurance'])],
            'coverage_organism' => ['nullable', 'string', 'max:100'],
            'coverage_number' => ['nullable', 'string', 'max:50'],
            'insurance_organism_id' => ['nullable', 'integer', 'exists:insurance_organisms,id'],
            'consent_data' => ['boolean'],
            'consent_reminders' => ['boolean'],
            'reminder_channel' => ['nullable', Rule::in(['sms', 'whatsapp', 'email'])],
            'preferred_language' => ['nullable', Rule::in(['fr', 'ar'])],
            'admin_notes' => ['nullable', 'string', 'max:2000'],
        ], [
            'phone.regex' => __('Numéro de téléphone invalide.'),
        ]);

        // RG-DP-04: a minor needs a guardian (name and phone).
        if (! empty($data['birth_date']) && Carbon::parse($data['birth_date'])->age < 18 && (empty($data['guardian_name']) || empty($data['guardian_phone']))) {
            throw ValidationException::withMessages(['guardian_name' => __('Pour un mineur, le nom et le téléphone du tuteur sont obligatoires.')]);
        }

        // RG-DP-03: CIN unique within the cabinet.
        if (! empty($data['cin'])) {
            $data['cin'] = mb_strtoupper(trim($data['cin']));
            $exists = Patient::query()->where('cin', $data['cin'])->when($patient, fn ($q) => $q->where('id', '!=', $patient->id))->exists();
            if ($exists) {
                throw ValidationException::withMessages(['cin' => __('Un patient avec ce numéro de CIN existe déjà.')]);
            }
        }

        foreach (['phone', 'emergency_contact_phone', 'guardian_phone'] as $field) {
            if (array_key_exists($field, $data)) {
                $data[$field] = Patient::normalizePhone($data[$field]);
            }
        }
        $data = $this->coverage($data);
        foreach (['reminder_channel', 'preferred_language'] as $field) {
            if (array_key_exists($field, $data) && $data[$field] === null) {
                unset($data[$field]);
            }
        }
        $data['last_name'] = trim($data['last_name']);
        $data['first_name'] = trim($data['first_name']);

        // Law 09-08: consent is recorded with its date.
        $consent = $data['consent_data'] ?? null;
        $reminders = $data['consent_reminders'] ?? null;
        unset($data['consent_data'], $data['consent_reminders']);
        if ($consent !== null) {
            $data['consent_data_at'] = $consent ? ($patient?->consent_data_at ?? now()) : null;
        }
        if ($reminders !== null) {
            $data['consent_reminders_at'] = $reminders ? ($patient?->consent_reminders_at ?? now()) : null;
        }

        return $data;
    }

    /** A collaborating doctor only sees their own patients when the cabinet says so (3.2). */
    private function visible(Builder $query): Builder
    {
        if ($this->current->role() === Role::Collaborateur && ! $this->current->cabinet()->setting('collaborators_see_all_patients', true)) {
            $uid = auth()->id();
            $query->where(fn ($w) => $w
                ->whereHas('appointments', fn ($a) => $a->where('doctor_id', $uid))
                ->orWhereHas('consultations', fn ($c) => $c->where('doctor_id', $uid)));
        }

        return $query;
    }

    private function authorizeVisible(Patient $patient): void
    {
        abort_unless($this->visible(Patient::query())->whereKey($patient->id)->exists(), 403);
    }

    private function summary(Patient $p): array
    {
        return [
            'id' => $p->id,
            'file_number' => $p->file_number,
            'full_name' => $p->full_name,
            'last_name' => $p->last_name,
            'first_name' => $p->first_name,
            'full_name_ar' => trim(($p->last_name_ar ?? '').' '.($p->first_name_ar ?? '')) ?: null,
            'sex' => $p->sex,
            'birth_date' => $p->birth_date?->toDateString(),
            'age' => $p->age,
            'phone' => $p->phone,
            'cin' => $p->cin,
            'coverage_type' => $p->coverage_type,
            'archived' => $p->archived_at !== null,
        ];
    }
}
