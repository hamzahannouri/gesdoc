<?php

namespace App\Http\Controllers;

use App\Models\Act;
use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\Consultation;
use App\Models\CreditNote;
use App\Models\DocumentTemplate;
use App\Models\Invoice;
use App\Models\MedicalHistory;
use App\Models\Patient;
use App\Models\PerformedAct;
use App\Models\Prescription;
use App\Models\PrescriptionTemplate;
use App\Services\Audit;
use App\Services\Sequence;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** 4.4 Consultation (E-07). */
class ConsultationController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    /** Opens a consultation without appointment (from the patient record). */
    public function start(Patient $patient)
    {
        $open = Consultation::query()->where('patient_id', $patient->id)->where('doctor_id', auth()->id())
            ->where('status', 'open')->latest('started_at')->first();
        $consultation = $open ?? Consultation::create([
            'patient_id' => $patient->id,
            'doctor_id' => auth()->id(),
            'started_at' => now(),
            'status' => 'open',
        ]);
        if (! $open) {
            Audit::log('consultation.open', $consultation);
        }

        return redirect()->route('consultations.show', $consultation);
    }

    public function show(Consultation $consultation)
    {
        $consultation->load(['patient', 'doctor', 'acts' => fn ($q) => $q->orderBy('performed_at'), 'addenda.user', 'appointment']);
        $patient = $consultation->patient;
        Audit::log('consultation.view', $consultation);
        $cabinet = $this->current->cabinet();

        $history = $patient->history()->where('active', true)->get();
        $previous = $patient->consultations()->with('doctor:id,name,title')
            ->where('id', '!=', $consultation->id)->orderByDesc('started_at')->limit(10)->get();

        $prescriptions = $patient->prescriptions()->with('lines')
            ->where(fn ($q) => $q->where('consultation_id', $consultation->id)->orWhere('status', 'issued'))
            ->orderByDesc('created_at')->limit(30)->get();

        return Inertia::render('consultations/show', [
            'consultation' => [
                ...$consultation->only(['id', 'status', 'reason', 'anamnesis', 'examination', 'diagnosis', 'plan', 'bmi', 'free_of_charge_alert', 'appointment_id', 'doctor_id']),
                ...collect(Consultation::VITALS)->mapWithKeys(fn ($k) => [$k => $consultation->{$k}])->all(),
                'icd10_codes' => $consultation->icd10_codes ?? [],
                'started_at' => $consultation->started_at->toIso8601String(),
                'closed_at' => $consultation->closed_at?->toIso8601String(),
                'editable' => $consultation->isEditable() && $consultation->doctor_id === auth()->id(),
                'doctor' => $consultation->doctor?->displayName(),
                'addenda' => $consultation->addenda->map(fn ($a) => ['id' => $a->id, 'body' => $a->body, 'author' => $a->user?->displayName(), 'created_at' => $a->created_at->toIso8601String()]),
                'acts' => $consultation->acts->map(fn (PerformedAct $a) => self::serializeAct($a)),
            ],
            'patient' => [
                ...$patient->only(['id', 'file_number', 'full_name', 'sex', 'age', 'phone', 'coverage_type', 'coverage_organism']),
                'birth_date' => $patient->birth_date?->toDateString(),
                'is_minor' => $patient->isMinor(),
            ],
            'allergies' => $history->where('type', 'allergy')->map(fn ($h) => ['id' => $h->id, 'label' => $h->label, 'note' => $h->note])->values(),
            'history' => $history->where('type', '!=', 'allergy')->map(fn (MedicalHistory $h) => $h->only(['id', 'type', 'label', 'note']) + ['date' => $h->date?->toDateString()])->values(),
            'historyTypes' => MedicalHistory::TYPES,
            'keyResults' => LabController::latestKey($patient),
            'previous' => $previous->map(fn ($c) => [
                'id' => $c->id,
                'started_at' => $c->started_at->toIso8601String(),
                'doctor' => $c->doctor?->displayName(),
                'reason' => $c->reason,
                'diagnosis' => $c->diagnosis,
                'plan' => $c->plan,
                'weight' => $c->weight, 'bp_systolic' => $c->bp_systolic, 'bp_diastolic' => $c->bp_diastolic,
            ]),
            'prescriptions' => $prescriptions->map(fn (Prescription $p) => PrescriptionController::serialize($p)),
            'documents' => $patient->documents()->where('consultation_id', $consultation->id)->orderByDesc('issued_at')
                ->get(['id', 'number', 'type', 'title', 'issued_at']),
            'actCatalog' => Act::query()->where('active', true)->orderBy('kind')->orderBy('label')
                ->get(['id', 'code', 'label', 'kind', 'price_cents', 'min_price_cents', 'max_price_cents']),
            'prescriptionTemplates' => PrescriptionTemplate::query()
                ->where(fn ($q) => $q->whereNull('doctor_id')->orWhere('doctor_id', auth()->id()))
                ->orderBy('name')->get(['id', 'name', 'type', 'lines']),
            'documentTemplates' => DocumentTemplate::query()->where('active', true)->orderBy('type')->orderBy('name')
                ->get(['id', 'type', 'code', 'name', 'language', 'requires_rest_days']),
            'appointmentTypes' => AppointmentType::query()->where('active', true)->orderBy('position')->get(['id', 'name', 'duration_minutes']),
            'thresholds' => $cabinet->setting('vitals_thresholds'),
            'boosterDays' => (int) $cabinet->setting('vaccine_booster_days', 365),
        ]);
    }

    /** CO-02 + RG-CO-04 (autosave every 30 s from the page). */
    public function update(Request $request, Consultation $consultation)
    {
        $this->ensureEditable($consultation);

        $rules = [];
        foreach (Consultation::TEXT_FIELDS as $f) {
            $rules[$f] = ['sometimes', 'nullable', 'string', 'max:20000'];
        }
        $data = $request->validate($rules + [
            'icd10_codes' => ['sometimes', 'nullable', 'array', 'max:10'],
            'icd10_codes.*' => ['string', 'max:10'],
            'bp_systolic' => ['sometimes', 'nullable', 'integer', 'between:40,300'],
            'bp_diastolic' => ['sometimes', 'nullable', 'integer', 'between:20,200'],
            'pulse' => ['sometimes', 'nullable', 'integer', 'between:20,250'],
            'temperature' => ['sometimes', 'nullable', 'numeric', 'between:30,45'],
            'weight' => ['sometimes', 'nullable', 'numeric', 'between:0.3,400'],
            'height' => ['sometimes', 'nullable', 'numeric', 'between:20,250'],
            'spo2' => ['sometimes', 'nullable', 'integer', 'between:40,100'],
            'glycemia' => ['sometimes', 'nullable', 'numeric', 'between:0.1,10'],
        ]);

        $consultation->fill($data);
        $consultation->bmi = Consultation::computeBmi($consultation->weight, $consultation->height);
        $dirty = array_keys($consultation->getDirty());
        $consultation->save();

        // Field names only: the content stays out of the audit log.
        if ($dirty && ! $request->boolean('autosave')) {
            Audit::log('consultation.update', $consultation, ['fields' => $dirty]);
        }

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['saved_at' => now()->toIso8601String(), 'bmi' => $consultation->bmi]);
        }

        return back();
    }

    /** RG-CO-02, RG-CO-03. */
    public function close(Consultation $consultation)
    {
        abort_unless($consultation->doctor_id === auth()->id(), 403);
        abort_if($consultation->status === 'closed', 422, 'Consultation déjà clôturée.');

        DB::transaction(function () use ($consultation) {
            $billable = $consultation->acts()->whereNull('cancelled_at')->exists();
            $consultation->update([
                'status' => 'closed',
                'closed_at' => now(),
                'free_of_charge_alert' => ! $billable,
            ]);
            $appointment = $consultation->appointment;
            if ($appointment && $appointment->status === 'in_consultation') {
                $appointment->transitionTo('done');
            }
        });
        Audit::log('consultation.close', $consultation, ['free_of_charge_alert' => $consultation->free_of_charge_alert]);
        Inertia::flash('toast', ['type' => 'success', 'message' => $consultation->free_of_charge_alert
            ? __('Consultation clôturée sans acte : l\'accueil sera alerté.')
            : __('Consultation clôturée. Les actes sont transmis à la caisse.')]);

        return redirect()->route('waiting-room.index');
    }

    /** RG-CO-02: after the edit window, a dated, signed note. */
    public function addendum(Request $request, Consultation $consultation)
    {
        abort_unless($consultation->status === 'closed', 422);
        $data = $request->validate(['body' => ['required', 'string', 'max:5000']]);
        $addendum = $consultation->addenda()->create(['cabinet_id' => $consultation->cabinet_id, 'user_id' => auth()->id(), 'body' => $data['body']]);
        Audit::log('consultation.addendum', $consultation, ['addendum_id' => $addendum->id]);

        return back();
    }

    /** CO-04, CO-09, RG-CO-05, RG-CO-06, RG-FA-07. */
    public function addAct(Request $request, Consultation $consultation)
    {
        abort_unless($consultation->doctor_id === auth()->id(), 403);
        abort_unless($consultation->status === 'open' || $consultation->isEditable(), 422, 'Consultation verrouillée.');

        $data = $request->validate([
            'act_id' => ['required', 'integer'],
            'quantity' => ['nullable', 'integer', 'between:1,20'],
            'unit_price_cents' => ['nullable', 'integer', 'min:0'],
            'details' => ['nullable', 'array'],
            'details.product' => ['nullable', 'string', 'max:150'],
            'details.batch' => ['nullable', 'string', 'max:50'],
            'details.expiry' => ['nullable', 'date'],
            'details.site' => ['nullable', 'string', 'max:100'],
            'details.result' => ['nullable', 'string', 'max:5000'],
            'next_booster_on' => ['nullable', 'date', 'after:today'],
        ]);
        $act = Act::query()->where('active', true)->findOrFail($data['act_id']);

        $price = $data['unit_price_cents'] ?? $act->price_cents;
        $min = $act->min_price_cents ?? $act->price_cents;
        $max = $act->max_price_cents ?? $act->price_cents;
        if ($price < $min || $price > $max) {
            throw ValidationException::withMessages(['unit_price_cents' => __('Le tarif doit rester entre :min et :max.', ['min' => mad($min), 'max' => mad($max)])]);
        }

        $details = array_filter($data['details'] ?? [], fn ($v) => $v !== null && $v !== '');
        $nextBooster = $data['next_booster_on'] ?? null;
        if ($act->kind === 'vaccination') {
            $missing = array_diff(['product', 'batch', 'expiry', 'site'], array_keys($details));
            if ($missing) {
                throw ValidationException::withMessages(['details' => __('Pour une vaccination, le vaccin, le lot, la date de péremption et le site d\'injection sont obligatoires.')]);
            }
            if (CarbonImmutable::parse($details['expiry'])->isPast()) {
                throw ValidationException::withMessages(['details.expiry' => __('Ce lot est périmé.')]);
            }
            $nextBooster ??= now()->addDays((int) $this->current->cabinet()->setting('vaccine_booster_days', 365))->toDateString();
        }

        $performed = PerformedAct::create([
            'consultation_id' => $consultation->id,
            'patient_id' => $consultation->patient_id,
            'doctor_id' => $consultation->doctor_id,
            'act_id' => $act->id,
            'code' => $act->code,
            'label' => $act->label,
            'kind' => $act->kind,
            'quantity' => $data['quantity'] ?? 1,
            'unit_price_cents' => $price,
            'details' => $details ?: null,
            'next_booster_on' => $nextBooster,
            'performed_at' => now(),
        ]);
        if ($consultation->free_of_charge_alert) {
            $consultation->update(['free_of_charge_alert' => false]);
        }
        Audit::log('act.create', $performed, ['code' => $act->code, 'price_cents' => $price]);

        return back();
    }

    /** RG-CO-05: an act is cancelled with a reason; once billed, a credit note is issued. */
    public function cancelAct(Request $request, PerformedAct $act)
    {
        abort_unless($act->doctor_id === auth()->id() || $this->current->can('billing.approve_discount'), 403);
        abort_if($act->cancelled_at !== null, 422, 'Acte déjà annulé.');
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']]);

        DB::transaction(function () use ($act, $data) {
            $act->update(['cancelled_at' => now(), 'cancel_reason' => $data['reason']]);
            if ($act->invoice_id) {
                $credit = CreditNote::create([
                    'invoice_id' => $act->invoice_id,
                    'number' => Sequence::nextFormatted($act->cabinet_id, 'credit_note', 'AV'),
                    'amount_cents' => $act->totalCents(),
                    'reason' => __('Annulation de l\'acte :code : :reason', ['code' => $act->code, 'reason' => $data['reason']]),
                    'created_by' => auth()->id(),
                ]);
                Invoice::query()->find($act->invoice_id)?->refreshStatus();
                Audit::log('credit_note.create', $credit, ['act_id' => $act->id]);
            }
        });
        Audit::log('act.cancel', $act, ['reason' => $data['reason']]);

        return back();
    }

    /** CO-05: follow-up appointment from the consultation. */
    public function followUp(Request $request, Consultation $consultation)
    {
        $data = $request->validate([
            'starts_at' => ['required', 'date', 'after:now'],
            'appointment_type_id' => ['nullable', 'integer'],
            'reason' => ['nullable', 'string', 'max:255'],
            'force' => ['boolean'],
        ]);
        $request->merge([
            'patient_id' => $consultation->patient_id,
            'doctor_id' => $consultation->doctor_id,
            'source' => 'follow_up',
            'reason' => $data['reason'] ?? __('Contrôle'),
        ]);

        return app(AppointmentController::class)->store($request);
    }

    private function ensureEditable(Consultation $consultation): void
    {
        abort_unless($consultation->doctor_id === auth()->id(), 403, 'Seul le médecin de la consultation peut la modifier.');
        if (! $consultation->isEditable()) {
            throw ValidationException::withMessages(['consultation' => __('Cette consultation est verrouillée : ajoutez une note complémentaire.')]);
        }
    }

    public static function serializeAct(PerformedAct $a): array
    {
        return [
            'id' => $a->id,
            'code' => $a->code,
            'label' => $a->label,
            'kind' => $a->kind,
            'quantity' => $a->quantity,
            'unit_price_cents' => $a->unit_price_cents,
            'total_cents' => $a->totalCents(),
            'details' => $a->details,
            'next_booster_on' => $a->next_booster_on?->toDateString(),
            'billed' => $a->invoice_id !== null,
            'cancelled_at' => $a->cancelled_at?->toIso8601String(),
            'cancel_reason' => $a->cancel_reason,
        ];
    }
}
