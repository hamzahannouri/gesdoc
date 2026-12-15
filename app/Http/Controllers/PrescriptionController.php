<?php

namespace App\Http\Controllers;

use App\Models\Consultation;
use App\Models\Exam;
use App\Models\Medication;
use App\Models\Patient;
use App\Models\Prescription;
use App\Models\PrescriptionLine;
use App\Models\PrescriptionTemplate;
use App\Services\Audit;
use App\Services\Sequence;
use App\Support\CurrentCabinet;
use App\Support\Verification;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** 4.5 Prescriptions and exam requests. */
class PrescriptionController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    public function store(Request $request, Consultation $consultation)
    {
        $this->ensureDoctor($consultation->doctor_id);
        $data = $this->validated($request);

        $prescription = DB::transaction(function () use ($consultation, $data) {
            $p = Prescription::create([
                'patient_id' => $consultation->patient_id,
                'doctor_id' => $consultation->doctor_id,
                'consultation_id' => $consultation->id,
                'type' => $data['type'],
                'language' => $data['language'],
                'notes' => $data['notes'] ?? null,
                'status' => 'draft',
            ]);
            $this->syncLines($p, $data['lines']);

            return $p;
        });
        Audit::log('prescription.create', $prescription);

        return $this->respond($request, $prescription);
    }

    public function update(Request $request, Prescription $prescription)
    {
        $this->ensureDoctor($prescription->doctor_id);
        if ($prescription->isLocked()) {
            throw ValidationException::withMessages(['prescription' => __('Une ordonnance émise ne se modifie plus : faites une correction.')]);
        }
        $data = $this->validated($request);
        DB::transaction(function () use ($prescription, $data) {
            $prescription->update(['type' => $data['type'], 'language' => $data['language'], 'notes' => $data['notes'] ?? null]);
            $this->syncLines($prescription, $data['lines']);
        });
        Audit::log('prescription.update', $prescription);

        return $this->respond($request, $prescription);
    }

    public function destroy(Prescription $prescription)
    {
        $this->ensureDoctor($prescription->doctor_id);
        abort_if($prescription->isLocked(), 422, 'Seul un brouillon peut être supprimé.');
        $prescription->lines()->delete();
        $prescription->delete();
        Audit::log('prescription.delete_draft', null, ['prescription_id' => $prescription->id]);

        return back();
    }

    /** Validation by the doctor: number + frozen copy (RG-OR-02, RG-CE-01). */
    public function issue(Request $request, Prescription $prescription)
    {
        $this->ensureDoctor($prescription->doctor_id);
        $this->doIssue($prescription);

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['prescription' => self::serialize($prescription->fresh('lines')), 'print_url' => route('prescriptions.print', $prescription)]);
        }

        return back();
    }

    /** RG-OR-02: a correction creates a new draft that will cancel the old prescription once issued. */
    public function correct(Prescription $prescription)
    {
        $this->ensureDoctor($prescription->doctor_id);
        abort_unless($prescription->status === 'issued', 422);
        abort_if($prescription->replacedBy()->exists(), 422, 'Une correction existe déjà.');

        $copy = $this->copyAsDraft($prescription, $prescription->consultation_id, $prescription->id);
        Audit::log('prescription.correct', $copy, ['replaces' => $prescription->number]);

        return back();
    }

    /** OR-04: renew a previous prescription in the current consultation. */
    public function renew(Consultation $consultation, Prescription $prescription)
    {
        $this->ensureDoctor($consultation->doctor_id);
        abort_unless($prescription->patient_id === $consultation->patient_id, 422);
        $copy = $this->copyAsDraft($prescription, $consultation->id, null);
        Audit::log('prescription.renew', $copy, ['from' => $prescription->number]);

        return back();
    }

    /** OR-03: prescription templates. */
    public function saveTemplate(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'type' => ['required', Rule::in(Prescription::TYPES)],
            'shared' => ['boolean'],
            'lines' => ['required', 'array', 'min:1', 'max:30'],
            'lines.*.label' => ['required', 'string', 'max:255'],
            'lines.*.medication_id' => ['nullable', 'integer'],
            'lines.*.exam_id' => ['nullable', 'integer'],
            'lines.*.dose' => ['nullable', 'string', 'max:100'],
            'lines.*.frequency' => ['nullable', 'string', 'max:100'],
            'lines.*.moment' => ['nullable', 'string', 'max:100'],
            'lines.*.duration' => ['nullable', 'string', 'max:100'],
            'lines.*.route' => ['nullable', 'string', 'max:50'],
            'lines.*.instructions' => ['nullable', 'string', 'max:255'],
        ]);
        PrescriptionTemplate::create([
            'doctor_id' => ($data['shared'] ?? false) ? null : auth()->id(),
            'name' => $data['name'],
            'type' => $data['type'],
            'lines' => $data['lines'],
        ]);
        \Inertia\Inertia::flash('toast', ['type' => 'success', 'message' => __('Ordonnance type enregistrée.')]);

        return back();
    }

    public function destroyTemplate(PrescriptionTemplate $template)
    {
        abort_unless($template->doctor_id === auth()->id() || $template->doctor_id === null && $this->current->can('settings.write'), 403);
        $template->delete();

        return back();
    }

    /** OR-01: search by brand name or INN. */
    public function searchMedications(Request $request)
    {
        $term = trim((string) $request->query('q'));
        if (mb_strlen($term) < 2) {
            return response()->json([]);
        }

        return response()->json(Medication::query()
            ->where(fn ($q) => $q->where('name', \App\Support\Sql::ilike(), $term.'%')->orWhere('dci', \App\Support\Sql::ilike(), '%'.$term.'%'))
            ->orderBy('name')->limit(15)
            ->get(['id', 'name', 'dci', 'dosage', 'form', 'presentation', 'ppv_cents']));
    }

    /** OR-06: biology and imaging lists. */
    public function searchExams(Request $request)
    {
        $term = trim((string) $request->query('q'));

        return response()->json(Exam::query()
            ->when($request->query('type'), fn ($q, $t) => $q->where('type', $t))
            ->when($term !== '', fn ($q) => $q->where(fn ($w) => $w->where('label', \App\Support\Sql::ilike(), '%'.$term.'%')->orWhere('code', \App\Support\Sql::ilike(), $term.'%')))
            ->orderBy('label')->limit(30)->get(['id', 'type', 'code', 'label', 'label_ar']));
    }

    /** RG-OR-01: printable prescription (A5 or A4). Printing locks it. */
    public function print(Request $request, Prescription $prescription)
    {
        if (! $prescription->isLocked()) {
            // Only the prescribing doctor validates; the assistant prints issued ones only.
            abort_unless($prescription->doctor_id === auth()->id(), 403, 'L\'ordonnance doit d\'abord être validée par le médecin.');
            $this->doIssue($prescription);
        }
        Audit::log('prescription.print', $prescription);

        $format = $request->query('format') === 'a4' ? 'A4' : 'A5';
        $html = str_replace('@page{size:A5', '@page{size:'.$format, $prescription->snapshot_html);
        if ($prescription->status === 'cancelled') {
            $html = str_replace('<body', '<body data-cancelled="1"', $html);
        }

        return response($html)->header('Content-Type', 'text/html; charset=UTF-8');
    }

    public static function serialize(Prescription $p): array
    {
        $allergies = self::allergyMatches($p);

        return [
            'id' => $p->id,
            'number' => $p->number,
            'type' => $p->type,
            'language' => $p->language,
            'status' => $p->status,
            'notes' => $p->notes,
            'consultation_id' => $p->consultation_id,
            'replaces_id' => $p->replaces_id,
            'issued_at' => $p->issued_at?->toIso8601String(),
            'lines' => $p->lines->map(fn (PrescriptionLine $l) => $l->only(['id', 'medication_id', 'exam_id', 'label', 'dose', 'frequency', 'moment', 'duration', 'route', 'instructions']) + ['posology' => $l->posology()]),
            'allergy_warnings' => $allergies,
        ];
    }

    /** OR-05: a line whose name or INN matches a declared allergy. */
    public static function allergyMatches(Prescription $p): array
    {
        if ($p->type !== 'medicaments') {
            return [];
        }
        $allergies = \App\Models\MedicalHistory::query()->where('patient_id', $p->patient_id)
            ->where('type', 'allergy')->where('active', true)->get()->pluck('label');
        if ($allergies->isEmpty()) {
            return [];
        }
        $warnings = [];
        foreach ($p->lines as $line) {
            $haystack = mb_strtolower($line->label.' '.($line->medication_id ? (Medication::query()->find($line->medication_id)?->dci ?? '') : ''));
            foreach ($allergies as $allergy) {
                foreach (preg_split('/[\s,;\/]+/', mb_strtolower($allergy)) as $word) {
                    if (mb_strlen($word) >= 4 && str_contains($haystack, $word)) {
                        $warnings[] = ['line' => $line->label, 'allergy' => $allergy];
                        break 2;
                    }
                }
            }
        }

        return $warnings;
    }

    private function doIssue(Prescription $prescription): void
    {
        if ($prescription->isLocked()) {
            return;
        }
        abort_if($prescription->lines()->count() === 0, 422, 'L\'ordonnance est vide.');

        DB::transaction(function () use ($prescription) {
            $prescription->number = Sequence::nextFormatted($prescription->cabinet_id, 'prescription', 'ORD');
            $prescription->issued_at = now();
            $prescription->status = 'issued';
            $prescription->verify_token = Verification::token();
            $prescription->snapshot_html = $this->render($prescription);
            $prescription->save();

            if ($prescription->replaces_id) {
                Prescription::query()->whereKey($prescription->replaces_id)->update(['status' => 'cancelled']);
            }
        });
        Audit::log('prescription.issue', $prescription, ['number' => $prescription->number]);
    }

    private function render(Prescription $prescription): string
    {
        $prescription->load(['lines', 'doctor', 'patient', 'replaces']);
        $patient = $prescription->patient;
        $weight = $patient->isMinor()
            ? Consultation::query()->where('patient_id', $patient->id)->whereNotNull('weight')->latest('started_at')->value('weight')
            : null;

        return view('print.prescription', [
            'cabinet' => $this->current->cabinet(),
            'prescription' => $prescription,
            'patient' => $patient,
            'doctor' => $prescription->doctor,
            'weight' => $weight,
            'locale' => $prescription->language,
        ])->render();
    }

    private function copyAsDraft(Prescription $source, ?int $consultationId, ?int $replacesId): Prescription
    {
        return DB::transaction(function () use ($source, $consultationId, $replacesId) {
            $copy = Prescription::create([
                'patient_id' => $source->patient_id,
                'doctor_id' => auth()->id(),
                'consultation_id' => $consultationId,
                'type' => $source->type,
                'language' => $source->language,
                'notes' => $source->notes,
                'status' => 'draft',
                'replaces_id' => $replacesId,
            ]);
            $this->syncLines($copy, $source->lines->map(fn ($l) => $l->only(['medication_id', 'exam_id', 'label', 'dose', 'frequency', 'moment', 'duration', 'route', 'instructions']))->all());

            return $copy;
        });
    }

    private function syncLines(Prescription $p, array $lines): void
    {
        $p->lines()->delete();
        foreach (array_values($lines) as $i => $line) {
            $p->lines()->create([
                'medication_id' => $line['medication_id'] ?? null,
                'exam_id' => $line['exam_id'] ?? null,
                'label' => $line['label'],
                'dose' => $line['dose'] ?? null,
                'frequency' => $line['frequency'] ?? null,
                'moment' => $line['moment'] ?? null,
                'duration' => $line['duration'] ?? null,
                'route' => $line['route'] ?? null,
                'instructions' => $line['instructions'] ?? null,
                'position' => $i,
            ]);
        }
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'type' => ['required', Rule::in(Prescription::TYPES)],
            'language' => ['required', Rule::in(['fr', 'ar'])],
            'notes' => ['nullable', 'string', 'max:2000'],
            'lines' => ['required', 'array', 'min:1', 'max:30'],
            'lines.*.label' => ['required', 'string', 'max:255'],
            'lines.*.medication_id' => ['nullable', 'integer', 'exists:medications,id'],
            'lines.*.exam_id' => ['nullable', 'integer', 'exists:exam_catalog,id'],
            'lines.*.dose' => ['nullable', 'string', 'max:100'],
            'lines.*.frequency' => ['nullable', 'string', 'max:100'],
            'lines.*.moment' => ['nullable', 'string', 'max:100'],
            'lines.*.duration' => ['nullable', 'string', 'max:100'],
            'lines.*.route' => ['nullable', 'string', 'max:50'],
            'lines.*.instructions' => ['nullable', 'string', 'max:255'],
        ]);
    }

    private function ensureDoctor(int $doctorId): void
    {
        abort_unless($doctorId === auth()->id(), 403, 'Seul le médecin prescripteur peut faire cette action.');
    }

    private function respond(Request $request, Prescription $p)
    {
        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['prescription' => self::serialize($p->fresh('lines'))]);
        }

        return back();
    }
}
