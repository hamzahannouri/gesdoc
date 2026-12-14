<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Services\Audit;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;

/** 4.16 Offline read-only mode: today's agenda and patients. */
class OfflineController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    /** Static shell served by the service worker when the network is down. */
    public function page()
    {
        return response()->view('offline')->header('Cache-Control', 'no-store');
    }

    /**
     * Snapshot of today and tomorrow for members allowed offline (RG-HL-01..05).
     * The browser encrypts it with a key derived from a PIN before storing it.
     */
    public function snapshot()
    {
        $membership = $this->current->membership();
        abort_unless($membership?->offline_allowed, 403, 'Mode hors ligne non autorisé pour ce compte.');

        $cabinet = $this->current->cabinet();
        $tz = $cabinet->timezone;
        $from = CarbonImmutable::now($tz)->startOfDay()->utc();
        $clinical = $this->current->can('clinical.read');

        $appointments = Appointment::query()
            ->with(['patient', 'doctor:id,name,title', 'type:id,name,color'])
            ->whereBetween('starts_at', [$from, $from->addDays(2)])
            ->whereNotIn('status', ['cancelled'])
            ->when($this->current->role()?->value === 'collaborateur', fn ($q) => $q->where('doctor_id', auth()->id()))
            ->orderBy('starts_at')->get();

        $patients = $appointments->pluck('patient')->filter()->unique('id')->values()->map(function ($p) use ($clinical) {
            $row = [
                'id' => $p->id, 'file_number' => $p->file_number, 'full_name' => $p->full_name,
                'birth_date' => $p->birth_date?->toDateString(), 'age' => $p->age, 'phone' => $p->phone,
                'coverage_type' => $p->coverage_type,
            ];
            if ($clinical) {
                $row['allergies'] = $p->history()->where('type', 'allergy')->where('active', true)->get()->pluck('label');
                $row['treatments'] = $p->history()->where('type', 'treatment')->where('active', true)->get()->pluck('label');
                $last = $p->consultations()->latest('started_at')->first();
                $row['last_consultation'] = $last ? ['date' => $last->started_at->toIso8601String(), 'reason' => $last->reason, 'diagnosis' => $last->diagnosis, 'plan' => $last->plan] : null;
            }

            return $row;
        });

        Audit::log('offline.snapshot', null, ['appointments' => $appointments->count(), 'patients' => $patients->count()]);

        return response()->json([
            'generated_at' => now()->toIso8601String(),
            'cabinet' => ['id' => $cabinet->id, 'name' => $cabinet->name, 'timezone' => $tz],
            'user' => ['id' => auth()->id(), 'name' => auth()->user()->name],
            'appointments' => $appointments->map(fn (Appointment $a) => [
                'id' => $a->id, 'starts_at' => $a->starts_at->toIso8601String(), 'ends_at' => $a->ends_at->toIso8601String(),
                'status' => $a->status, 'doctor' => $a->doctor?->displayName(), 'type' => $a->type?->name,
                'color' => $a->type?->color, 'patient_id' => $a->patient_id, 'reason' => $clinical ? $a->reason : null,
            ]),
            'patients' => $patients,
        ])->header('Cache-Control', 'no-store');
    }
}
