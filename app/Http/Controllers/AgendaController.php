<?php

namespace App\Http\Controllers;

use App\Models\AgendaBlock;
use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\DoctorSchedule;
use App\Models\User;
use App\Services\AgendaService;
use App\Services\Audit;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** 4.1 Agenda (E-03). */
class AgendaController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    public function index()
    {
        $cabinet = $this->current->cabinet();

        return Inertia::render('agenda/index', [
            'doctors' => $cabinet->doctors()->get()->map(fn ($d) => [
                'id' => $d->id, 'name' => $d->displayName(), 'color' => $d->agenda_color ?: '#2563eb',
            ]),
            'types' => AppointmentType::query()->where('active', true)->orderBy('position')->get(['id', 'name', 'duration_minutes', 'color']),
            'blockKinds' => AgendaBlock::KINDS,
            'settings' => [
                'opening_time' => $cabinet->setting('opening_time'),
                'closing_time' => $cabinet->setting('closing_time'),
            ],
            'schedules' => DoctorSchedule::query()->get(['doctor_id', 'weekday', 'starts_at', 'ends_at']),
        ]);
    }

    /** JSON feed for FullCalendar. */
    public function events(Request $request)
    {
        $data = $request->validate([
            'start' => ['required', 'date'], 'end' => ['required', 'date'],
            'doctor_id' => ['nullable', 'integer'],
        ]);
        $start = parse_local($data['start']);
        $end = parse_local($data['end']);

        $appointments = Appointment::query()
            ->with(['patient:id,first_name,last_name,file_number,phone', 'type:id,name,color', 'doctor:id,name,title'])
            ->where('starts_at', '<', $end)->where('ends_at', '>', $start)
            ->when($data['doctor_id'] ?? null, fn ($q, $id) => $q->where('doctor_id', $id))
            ->get();

        $blocks = AgendaBlock::query()
            ->where('starts_at', '<', $end)->where('ends_at', '>', $start)
            ->when($data['doctor_id'] ?? null, fn ($q, $id) => $q->where(fn ($w) => $w->where('doctor_id', $id)->orWhereNull('doctor_id')))
            ->get();

        return response()->json([
            'appointments' => $appointments->map(fn (Appointment $a) => self::serialize($a))->values(),
            'blocks' => $blocks->map(fn (AgendaBlock $b) => [
                'id' => $b->id, 'doctor_id' => $b->doctor_id, 'kind' => $b->kind, 'label' => $b->label,
                'starts_at' => $b->starts_at->toIso8601String(), 'ends_at' => $b->ends_at->toIso8601String(),
            ])->values(),
        ]);
    }

    public static function serialize(Appointment $a): array
    {
        $noShows = null;

        return [
            'id' => $a->id,
            'doctor_id' => $a->doctor_id,
            'doctor' => $a->doctor?->displayName(),
            'patient' => $a->patient ? [
                'id' => $a->patient->id, 'full_name' => $a->patient->full_name,
                'file_number' => $a->patient->file_number, 'phone' => $a->patient->phone,
            ] : null,
            'type' => $a->type ? ['id' => $a->type->id, 'name' => $a->type->name, 'color' => $a->type->color] : null,
            'starts_at' => $a->starts_at->toIso8601String(),
            'ends_at' => $a->ends_at->toIso8601String(),
            'status' => $a->status,
            'reason' => $a->reason,
            'notes' => $a->notes,
            'source' => $a->source,
            'forced_overbooking' => $a->forced_overbooking,
            'is_urgent' => $a->is_urgent,
            'allowed_transitions' => Appointment::TRANSITIONS[$a->status] ?? [],
        ];
    }

    /** P-03: next free slot for the chosen doctor and type. */
    public function nextSlot(Request $request)
    {
        $data = $request->validate([
            'doctor_id' => ['required', 'integer'],
            'appointment_type_id' => ['nullable', 'integer'],
            'duration' => ['nullable', 'integer', 'min:5', 'max:240'],
            'from' => ['nullable', 'date'],
        ]);
        $this->ensureDoctor($data['doctor_id']);
        $duration = $data['duration'] ?? AppointmentType::query()->find($data['appointment_type_id'] ?? 0)?->duration_minutes ?? 20;
        $slot = (new AgendaService($this->current->cabinet()))
            ->nextFreeSlot($data['doctor_id'], $duration, isset($data['from']) ? parse_local($data['from']) : null);

        return response()->json([
            'starts_at' => $slot?->toIso8601String(),
            'ends_at' => $slot?->addMinutes($duration)->toIso8601String(),
        ]);
    }

    /** AG-05 / AG-03: block a period (leave, home visit, meeting, on-call, holiday). */
    public function storeBlock(Request $request)
    {
        $data = $request->validate([
            'doctor_id' => ['nullable', 'integer'],
            'kind' => ['required', Rule::in(AgendaBlock::KINDS)],
            'label' => ['nullable', 'string', 'max:255'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['required', 'date', 'after:starts_at'],
        ]);
        if ($data['doctor_id'] ?? null) {
            $this->ensureDoctor($data['doctor_id']);
        }
        $block = AgendaBlock::create([...$data,
            'starts_at' => parse_local($data['starts_at']),
            'ends_at' => parse_local($data['ends_at']),
            'created_by' => auth()->id(),
        ]);
        Audit::log('agenda.block.create', $block);

        return back();
    }

    public function destroyBlock(AgendaBlock $block)
    {
        Audit::log('agenda.block.delete', $block, ['kind' => $block->kind]);
        $block->delete();

        return back();
    }

    /** P-07: print a day of the agenda. */
    public function print(Request $request)
    {
        $tz = $this->current->cabinet()->timezone;
        $date = CarbonImmutable::parse($request->query('date', now($tz)->toDateString()), $tz)->startOfDay();
        $appointments = Appointment::query()
            ->with(['patient', 'doctor', 'type'])
            ->whereBetween('starts_at', [$date->utc(), $date->addDay()->utc()])
            ->whereNotIn('status', ['cancelled'])
            ->when($request->query('doctor_id'), fn ($q, $id) => $q->where('doctor_id', $id))
            ->orderBy('doctor_id')->orderBy('starts_at')->get();
        Audit::log('agenda.print', meta: ['date' => $date->toDateString()]);

        $doctorName = $request->query('doctor_id') ? User::query()->find($request->query('doctor_id'))?->displayName() : null;

        return view('print.agenda', ['date' => $date, 'appointments' => $appointments, 'cabinet' => $this->current->cabinet(), 'doctorName' => $doctorName, 'locale' => app()->getLocale()]);
    }

    private function ensureDoctor(int $doctorId): void
    {
        abort_unless($this->current->cabinet()->doctors()->where('users.id', $doctorId)->exists(), 422, 'Médecin inconnu dans ce cabinet.');
    }
}
