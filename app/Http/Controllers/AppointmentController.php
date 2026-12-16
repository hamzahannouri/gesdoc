<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\Patient;
use App\Services\AgendaService;
use App\Services\Audit;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** AG-02, AG-04, RG-AG-01, RG-AG-02. */
class AppointmentController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    public function store(Request $request)
    {
        $data = $request->validate([
            'patient_id' => ['required', 'integer'],
            'doctor_id' => ['required', 'integer'],
            'appointment_type_id' => ['nullable', 'integer'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
            'reason' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'source' => ['nullable', Rule::in(['reception', 'phone', 'walk_in', 'follow_up'])],
            'force' => ['boolean'],
        ]);

        $patient = Patient::query()->findOrFail($data['patient_id']);
        [$start, $end] = $this->period($data);
        $forced = $this->checkAvailability($data['doctor_id'], $start, $end, (bool) ($data['force'] ?? false));

        $appointment = DB::transaction(function () use ($data, $patient, $start, $end, $forced) {
            $a = Appointment::create([
                'patient_id' => $patient->id,
                'doctor_id' => $data['doctor_id'],
                'appointment_type_id' => $data['appointment_type_id'] ?? null,
                'starts_at' => $start,
                'ends_at' => $end,
                'reason' => $data['reason'] ?? null,
                'notes' => $data['notes'] ?? null,
                'source' => $data['source'] ?? 'reception',
                'forced_overbooking' => $forced,
                'status' => 'planned',
                'created_by' => auth()->id(),
            ]);
            $a->statusChanges()->create(['cabinet_id' => $a->cabinet_id, 'from_status' => null, 'to_status' => 'planned', 'user_id' => auth()->id(), 'created_at' => now()]);

            return $a;
        });
        Audit::log('appointment.create', $appointment, ['forced' => $forced]);

        return $this->respond($request, $appointment, 'Rendez-vous enregistré.');
    }

    /** Move (drag and drop), resize or edit. */
    public function update(Request $request, Appointment $appointment)
    {
        $data = $request->validate([
            'doctor_id' => ['sometimes', 'integer'],
            'appointment_type_id' => ['sometimes', 'nullable', 'integer'],
            'starts_at' => ['sometimes', 'date'],
            'ends_at' => ['sometimes', 'nullable', 'date'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:255'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'force' => ['boolean'],
        ]);

        if (in_array($appointment->status, ['done', 'cancelled', 'no_show', 'in_consultation'], true)
            && (isset($data['starts_at']) || isset($data['doctor_id']))) {
            throw ValidationException::withMessages(['starts_at' => __('Ce rendez-vous ne peut plus être déplacé.')]);
        }

        $merged = [
            'doctor_id' => $data['doctor_id'] ?? $appointment->doctor_id,
            'appointment_type_id' => array_key_exists('appointment_type_id', $data) ? $data['appointment_type_id'] : $appointment->appointment_type_id,
            'starts_at' => $data['starts_at'] ?? $appointment->starts_at->toIso8601String(),
            'ends_at' => $data['ends_at'] ?? (isset($data['starts_at'])
                ? parse_local($data['starts_at'])->addMinutes($appointment->starts_at->diffInMinutes($appointment->ends_at))->toIso8601String()
                : $appointment->ends_at->toIso8601String()),
        ];
        [$start, $end] = $this->period($merged);
        $moved = ! $start->eq($appointment->starts_at) || ! $end->eq($appointment->ends_at) || $merged['doctor_id'] !== $appointment->doctor_id;
        $forced = $moved
            ? $this->checkAvailability($merged['doctor_id'], $start, $end, (bool) ($data['force'] ?? false), $appointment->id)
            : $appointment->forced_overbooking;

        $before = $appointment->only(['doctor_id', 'starts_at', 'ends_at']);
        $appointment->update([
            'doctor_id' => $merged['doctor_id'],
            'appointment_type_id' => $merged['appointment_type_id'],
            'starts_at' => $start,
            'ends_at' => $end,
            'forced_overbooking' => $forced,
            ...array_intersect_key($data, array_flip(['reason', 'notes'])),
        ]);
        Audit::log($moved ? 'appointment.move' : 'appointment.update', $appointment, $moved ? ['from' => $before['starts_at']?->toIso8601String()] : []);

        return $this->respond($request, $appointment, $moved ? 'Rendez-vous déplacé.' : 'Rendez-vous modifié.');
    }

    /** RG-AG-02: status change through the allowed transitions only. */
    public function status(Request $request, Appointment $appointment)
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(array_keys(Appointment::TRANSITIONS))],
            'cancel_reason' => ['nullable', 'string', 'max:255'],
        ]);

        if ($data['status'] === 'in_consultation') {
            // The doctor calls the patient from the waiting room (SA-02).
            abort_unless($this->current->can('consult.perform'), 403);
        }

        $extra = $data['status'] === 'cancelled' ? ['cancel_reason' => $data['cancel_reason'] ?? null] : [];
        if ($data['status'] === 'planned') {
            $extra['arrived_at'] = null;
        }
        $appointment->transitionTo($data['status'], $extra);
        Audit::log('appointment.status', $appointment, ['to' => $data['status']]);

        return $this->respond($request, $appointment, 'Statut mis à jour.');
    }

    /** SA-03: an emergency goes to the head of the queue. */
    public function urgent(Request $request, Appointment $appointment)
    {
        $appointment->update(['is_urgent' => ! $appointment->is_urgent]);
        Audit::log('appointment.urgent', $appointment, ['urgent' => $appointment->is_urgent]);

        return $this->respond($request, $appointment, $appointment->is_urgent ? 'Patient passé en urgence.' : 'Urgence retirée.');
    }

    /** E-04: the patient leaves (status "Parti"). */
    public function leave(Request $request, Appointment $appointment)
    {
        abort_unless($appointment->status === 'done', 422);
        $appointment->update(['left_at' => now()]);
        Audit::log('appointment.leave', $appointment);

        return $this->respond($request, $appointment, 'Patient parti.');
    }

    /** @return array{0: CarbonImmutable, 1: CarbonImmutable} */
    private function period(array $data): array
    {
        $start = parse_local($data['starts_at']);
        if (! empty($data['ends_at'])) {
            $end = parse_local($data['ends_at']);
        } else {
            $minutes = AppointmentType::query()->find($data['appointment_type_id'] ?? 0)?->duration_minutes ?? 20;
            $end = $start->addMinutes($minutes);
        }
        if ($end->lte($start)) {
            throw ValidationException::withMessages(['ends_at' => __('La fin doit être après le début.')]);
        }

        return [$start, $end];
    }

    /**
     * RG-AG-01: no overlap for a doctor, no booking on a blocked period or outside working hours,
     * unless the user forces it (overbooking is flagged and audited).
     */
    private function checkAvailability(int $doctorId, CarbonImmutable $start, CarbonImmutable $end, bool $force, ?int $ignoreId = null): bool
    {
        abort_unless($this->current->cabinet()->doctors()->where('users.id', $doctorId)->exists(), 422, 'Médecin inconnu dans ce cabinet.');

        $agenda = new AgendaService($this->current->cabinet());
        $problems = [];
        if (Appointment::overlapping($doctorId, $start, $end, $ignoreId)->exists()) {
            $problems[] = __('Ce créneau chevauche un autre rendez-vous du médecin.');
        }
        if ($agenda->isBlocked($doctorId, $start, $end)) {
            $problems[] = __('Ce créneau est bloqué (congé, visite, réunion ou jour férié).');
        }
        if (! $agenda->isWithinWorkingHours($doctorId, $start, $end)) {
            $problems[] = __('Ce créneau est en dehors des horaires du médecin.');
        }

        if ($problems && ! $force) {
            throw ValidationException::withMessages(['conflict' => implode(' ', $problems)]);
        }

        return $problems !== [];
    }

    private function respond(Request $request, Appointment $appointment, string $message)
    {
        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['appointment' => AgendaController::serialize($appointment->fresh(['patient', 'type', 'doctor'])), 'message' => __($message)]);
        }
        Inertia::flash('toast', ['type' => 'success', 'message' => __($message)]);

        return back();
    }
}
