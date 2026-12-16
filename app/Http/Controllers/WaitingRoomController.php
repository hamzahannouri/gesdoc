<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Models\Consultation;
use App\Models\Patient;
use App\Services\Audit;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

/** 4.2 Waiting room (E-04). */
class WaitingRoomController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    public function index(Request $request)
    {
        $tz = $this->current->cabinet()->timezone;
        $dayStart = CarbonImmutable::now($tz)->startOfDay()->utc();

        $appointments = Appointment::query()
            ->with(['patient:id,first_name,last_name,file_number,phone,birth_date', 'doctor:id,name,title', 'type:id,name,color', 'consultation:id,appointment_id,status'])
            ->whereBetween('starts_at', [$dayStart, $dayStart->addDay()])
            ->whereIn('status', ['planned', 'confirmed', 'arrived', 'in_consultation', 'done'])
            ->when($request->query('doctor_id'), fn ($q, $id) => $q->where('doctor_id', $id))
            ->get();

        // RG-SA-01: urgent first, then appointment time; walk-ins by arrival time.
        $queue = $appointments->filter(fn ($a) => in_array($a->queueState(), ['waiting', 'in_consultation', 'to_pay', 'left'], true))
            ->sortBy(fn (Appointment $a) => [
                ['in_consultation' => 0, 'waiting' => 1, 'to_pay' => 2, 'left' => 3][$a->queueState()],
                $a->is_urgent ? 0 : 1,
                ($a->source === 'walk_in' ? $a->arrived_at : $a->starts_at)?->timestamp ?? PHP_INT_MAX,
            ])->values();

        $expected = $appointments->whereIn('status', ['planned', 'confirmed'])->sortBy('starts_at')->values();

        return Inertia::render('waiting-room/index', [
            'queue' => $queue->map(fn (Appointment $a) => [
                ...AgendaController::serialize($a),
                'queue_state' => $a->queueState(),
                'arrived_at' => $a->arrived_at?->toIso8601String(),
                'called_at' => $a->called_at?->toIso8601String(),
                'consultation_id' => $a->consultation?->id,
            ]),
            'expected' => $expected->map(fn (Appointment $a) => AgendaController::serialize($a)),
            'doctors' => $this->current->cabinet()->doctors()->get()->map(fn ($d) => ['id' => $d->id, 'name' => $d->displayName()]),
            'filters' => ['doctor_id' => $request->query('doctor_id')],
            'serverTime' => now()->toIso8601String(),
        ]);
    }

    /** AG-06 / P-02: a patient without appointment joins the queue. */
    public function walkIn(Request $request)
    {
        $data = $request->validate([
            'patient_id' => ['required', 'integer'],
            'doctor_id' => ['required', 'integer'],
            'reason' => ['nullable', 'string', 'max:255'],
            'is_urgent' => ['boolean'],
        ]);
        abort_unless($this->current->cabinet()->doctors()->where('users.id', $data['doctor_id'])->exists(), 422);
        $patient = Patient::query()->findOrFail($data['patient_id']);

        $appointment = DB::transaction(function () use ($data, $patient) {
            $a = Appointment::create([
                'patient_id' => $patient->id,
                'doctor_id' => $data['doctor_id'],
                'starts_at' => now(),
                'ends_at' => now()->addMinutes(15),
                'status' => 'arrived',
                'source' => 'walk_in',
                'reason' => $data['reason'] ?? null,
                'is_urgent' => (bool) ($data['is_urgent'] ?? false),
                'arrived_at' => now(),
                'forced_overbooking' => true,
                'created_by' => auth()->id(),
            ]);
            $a->statusChanges()->create(['cabinet_id' => $a->cabinet_id, 'from_status' => null, 'to_status' => 'arrived', 'user_id' => auth()->id(), 'created_at' => now()]);

            return $a;
        });
        Audit::log('appointment.walk_in', $appointment);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Patient ajouté à la salle d\'attente.')]);

        return back();
    }

    /** SA-02 / CO-01: the doctor calls the patient; the consultation opens with the file loaded. */
    public function call(Appointment $appointment)
    {
        abort_unless(in_array($appointment->status, ['arrived', 'in_consultation'], true), 422, 'Le patient n\'est pas en salle d\'attente.');

        $consultation = DB::transaction(function () use ($appointment) {
            if ($appointment->status === 'arrived') {
                $appointment->transitionTo('in_consultation');
            }

            return Consultation::query()->firstOrCreate(
                ['appointment_id' => $appointment->id],
                [
                    'patient_id' => $appointment->patient_id,
                    'doctor_id' => auth()->id(),
                    'reason' => $appointment->reason,
                    'started_at' => now(),
                    'status' => 'open',
                ],
            );
        });
        Audit::log('consultation.open', $consultation);

        return redirect()->route('consultations.show', $consultation);
    }
}
