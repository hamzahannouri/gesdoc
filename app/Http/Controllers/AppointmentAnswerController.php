<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Services\Audit;
use App\Services\Portal\PortalService;
use App\Support\CurrentCabinet;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * RA-02: public page reached from the link of a reminder. The patient confirms or cancels.
 * The page shows only the date, the time and the cabinet (RG-RA-02); the link stops
 * working once the appointment has started.
 */
class AppointmentAnswerController extends Controller
{
    public function __construct(private CurrentCabinet $current, private PortalService $portal) {}

    private function find(string $token): Appointment
    {
        abort_unless(preg_match('/^[A-Za-z0-9]{16}$/', $token) === 1, 404);
        $this->current->clear();

        return Appointment::withoutGlobalScopes()->with(['cabinet', 'patient'])->where('reminder_token', $token)->firstOrFail();
    }

    public function show(Request $request, string $token)
    {
        $done = $request->boolean('nouveau') ? 'new' : ($request->boolean('deplace') ? 'moved' : null);

        return $this->page($this->find($token), $done);
    }

    public function answer(Request $request, string $token)
    {
        $appointment = $this->find($token);
        $data = $request->validate(['action' => ['required', Rule::in(['confirm', 'cancel'])]]);

        if ($this->open($appointment)) {
            $this->current->runAs($appointment->cabinet, function () use ($appointment, $data) {
                if ($data['action'] === 'confirm' && $appointment->status === 'planned') {
                    $appointment->transitionTo('confirmed', ['patient_answered_at' => now()]);
                } elseif ($data['action'] === 'cancel') {
                    $appointment->transitionTo('cancelled', ['patient_answered_at' => now(), 'cancel_reason' => 'Annulé par le patient (lien du rappel)']);
                }
                Audit::log('appointment.patient_'.$data['action'], $appointment);
            });
        }

        return $this->page($appointment->fresh(['cabinet', 'patient']), $data['action']);
    }

    private function open(Appointment $appointment): bool
    {
        return in_array($appointment->status, ['planned', 'confirmed'], true) && $appointment->starts_at->isFuture();
    }

    private function page(Appointment $appointment, ?string $done = null)
    {
        $cabinet = $appointment->cabinet;
        $locale = $appointment->patient?->preferred_language === 'ar' ? 'ar' : 'fr';
        $start = $appointment->starts_at->setTimezone($cabinet->timezone);

        return response()->view('appointment-answer', [
            'locale' => $locale,
            'token' => $appointment->reminder_token,
            'cabinet' => $cabinet,
            'date' => $start->format('d/m/Y'),
            'time' => $start->format('H:i'),
            'status' => $appointment->status,
            'open' => $this->open($appointment),
            'done' => $done,
            'canMove' => $cabinet->setting('portal_enabled') && $this->portal->bookingOpen($cabinet)
                && $appointment->appointment_type_id !== null && $this->portal->changeable($appointment),
        ])->header('X-Robots-Tag', 'noindex, nofollow')->header('Referrer-Policy', 'no-referrer');
    }
}
