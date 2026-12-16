<?php

namespace App\Http\Controllers;

use App\Models\Consultation;
use App\Models\InsuranceOrganism;
use App\Models\Patient;
use App\Models\PriorAuthorization;
use App\Services\Audit;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** 4.8 Feuilles de soins AMO, accords préalables. */
class AmoController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    private function followUpDays(): int
    {
        return (int) $this->current->cabinet()->setting('prior_auth_follow_up_days', 15);
    }

    /** AM-04: requests and their status; pending ones without news are flagged. */
    public function index(Request $request)
    {
        $status = $request->query('statut', 'pending');
        $today = CarbonImmutable::now($this->current->cabinet()->timezone)->startOfDay();
        $days = $this->followUpDays();

        $items = PriorAuthorization::query()
            ->with('patient:id,first_name,last_name,file_number', 'organism:id,name', 'doctor:id,name,title')
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->orderBy('requested_on')->paginate(30)->withQueryString()
            ->through(fn (PriorAuthorization $a) => [
                'id' => $a->id,
                'patient' => $a->patient->only(['id', 'full_name', 'file_number']),
                'organism' => $a->organism?->name,
                'doctor' => $a->doctor?->displayName(),
                'subject' => $a->subject,
                'requested_on' => $a->requested_on->toDateString(),
                'status' => $a->status,
                'decided_on' => $a->decided_on?->toDateString(),
                'reference' => $a->reference,
                'last_follow_up_on' => $a->last_follow_up_on?->toDateString(),
                'notes' => $a->notes,
                'needs_follow_up' => $a->needsFollowUp($days, $today),
            ]);

        return Inertia::render('amo/prior-authorizations', [
            'items' => $items,
            'status' => $status,
            'followUpDays' => $days,
            'counts' => PriorAuthorization::query()->selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status'),
            'organisms' => InsuranceOrganism::options(),
            'doctors' => $this->current->cabinet()->doctors()->get()->map(fn ($d) => ['id' => $d->id, 'name' => $d->displayName()]),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'patient_id' => ['required', 'integer'],
            'insurance_organism_id' => ['nullable', 'integer', 'exists:insurance_organisms,id'],
            'doctor_id' => ['nullable', 'integer'],
            'subject' => ['required', 'string', 'max:255'],
            'requested_on' => ['required', 'date'],
            'reference' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $patient = Patient::query()->findOrFail($data['patient_id']);
        if (! empty($data['doctor_id'])) {
            abort_unless($this->current->cabinet()->doctors()->whereKey($data['doctor_id'])->exists(), 422);
        }
        $data['insurance_organism_id'] ??= $patient->insurance_organism_id;
        $auth = PriorAuthorization::create($data + ['created_by' => auth()->id(), 'status' => 'pending']);
        Audit::log('prior_auth.create', $auth);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Demande d\'accord préalable enregistrée.')]);

        return back();
    }

    /** Status change or follow-up (relance) of one request. */
    public function update(Request $request, PriorAuthorization $authorization)
    {
        $data = $request->validate([
            'action' => ['required', Rule::in(['follow_up', 'approved', 'rejected', 'cancelled', 'reopen'])],
            'date' => ['nullable', 'date'],
            'reference' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $today = CarbonImmutable::now($this->current->cabinet()->timezone)->toDateString();
        $date = $data['date'] ?? $today;

        match ($data['action']) {
            'follow_up' => $authorization->status === 'pending'
                ? $authorization->update(['last_follow_up_on' => $date])
                : abort(422),
            'reopen' => $authorization->update(['status' => 'pending', 'decided_on' => null]),
            default => $authorization->update(['status' => $data['action'], 'decided_on' => $date]),
        };
        $extra = array_filter(['reference' => $data['reference'] ?? null, 'notes' => $data['notes'] ?? null], fn ($v) => $v !== null);
        if ($extra) {
            $authorization->update($extra);
        }
        Audit::log('prior_auth.'.$data['action'], $authorization);

        return back();
    }

    /** AM-02: printable summary to attach to the organism's care sheet. */
    public function careSheet(Consultation $consultation)
    {
        $consultation->load([
            'patient.organism',
            'doctor',
            'acts' => fn ($q) => $q->whereNull('cancelled_at')->with('act:id,key_letter,coefficient'),
            'prescriptions' => fn ($q) => $q->where('status', 'issued')->with('lines.medication'),
        ]);
        Audit::log('consultation.care_sheet', $consultation);

        return view('print.care-sheet', [
            'cabinet' => $this->current->cabinet(),
            'consultation' => $consultation,
            'patient' => $consultation->patient,
            'locale' => app()->getLocale(),
        ]);
    }
}
