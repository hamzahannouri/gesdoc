<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\Cabinet;
use App\Models\Patient;
use App\Services\Portal\PortalService;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Section 4.14: the cabinet's public page (PP-03), online booking (PP-01) and the patient's
 * own appointments, to move or cancel them (PP-02). No account: the phone number is confirmed
 * by an SMS code, and no medical data is ever shown (RG-PP-01).
 */
class PortalController extends Controller
{
    private const VERIFIED_MINUTES = 30;

    public function __construct(private PortalService $portal) {}

    public function show(Request $request, string $slug)
    {
        $cabinet = $this->open($request, $slug);
        $doctors = $this->portal->doctors($cabinet);

        return $this->view('portal.show', $cabinet, [
            'doctors' => $doctors,
            'hours' => $this->portal->hours($cabinet),
            'booking' => $this->portal->bookingOpen($cabinet) && $this->portal->types($cabinet)->isNotEmpty() && $doctors->isNotEmpty(),
        ], indexable: true);
    }

    public function booking(Request $request, string $slug)
    {
        $cabinet = $this->open($request, $slug);
        abort_unless($this->portal->bookingOpen($cabinet), 404);
        $doctors = $this->portal->doctors($cabinet);
        $types = $this->portal->types($cabinet);
        abort_if($doctors->isEmpty() || $types->isEmpty(), 404);

        $doctor = $doctors->firstWhere('id', (int) $request->query('medecin')) ?? ($doctors->count() === 1 ? $doctors->first() : null);
        $type = $types->firstWhere('id', (int) $request->query('type')) ?? ($types->count() === 1 ? $types->first() : null);

        return $this->view('portal.book', $cabinet, [
            'doctors' => $doctors, 'types' => $types, 'doctor' => $doctor, 'type' => $type,
            'slots' => $doctor && $type ? $this->portal->slots($cabinet, $doctor->id, $type) : [],
            'old' => $request->session()->get('portal.identity', []),
        ]);
    }

    public function hold(Request $request, string $slug)
    {
        $cabinet = $this->open($request, $slug);
        abort_unless($this->portal->bookingOpen($cabinet), 404);
        $data = $request->validate([
            'doctor_id' => ['required', 'integer'],
            'type_id' => ['required', 'integer'],
            'start' => ['required', 'date'],
            'last_name' => ['required', 'string', 'max:100'],
            'first_name' => ['required', 'string', 'max:100'],
            'sex' => ['required', Rule::in(['M', 'F'])],
            'phone' => ['required', 'string', 'max:30'],
            'reminders' => ['nullable', 'boolean'],
            'consent' => ['accepted'],
        ], ['consent.accepted' => __('Cochez la case pour que le cabinet puisse enregistrer votre rendez-vous.')]);

        $doctor = $this->portal->doctors($cabinet)->firstWhere('id', (int) $data['doctor_id']) ?? abort(404);
        $type = $this->portal->types($cabinet)->firstWhere('id', (int) $data['type_id']) ?? abort(404);
        $phone = $this->phone($data['phone']);
        $start = CarbonImmutable::parse($data['start'])->utc();
        $identity = ['last_name' => $data['last_name'], 'first_name' => $data['first_name'], 'sex' => $data['sex'], 'phone' => $phone, 'reminders' => (bool) ($data['reminders'] ?? false), 'locale' => app()->getLocale()];
        $request->session()->put('portal.identity', Arr::except($identity, ['locale']));

        $this->assertSlot($cabinet, $doctor->id, $type, $start);
        $this->portal->sendCode($cabinet, $phone, app()->getLocale());
        $request->session()->put('portal.pending', [
            'cabinet_id' => $cabinet->id, 'purpose' => 'book', 'phone' => $phone,
            'doctor_id' => $doctor->id, 'type_id' => $type->id, 'start' => $start->toIso8601String(), 'identity' => $identity,
        ]);

        return redirect()->route('portal.code', $slug);
    }

    public function code(Request $request, string $slug)
    {
        $cabinet = $this->open($request, $slug);
        $pending = $this->pending($request, $cabinet) ?? redirect()->route('portal.show', $slug);
        if ($pending instanceof Response) {
            return $pending;
        }

        return $this->view('portal.code', $cabinet, ['phone' => $this->mask($pending['phone']), 'purpose' => $pending['purpose']]);
    }

    public function resend(Request $request, string $slug)
    {
        $cabinet = $this->open($request, $slug);
        $pending = $this->pending($request, $cabinet) ?? abort(404);
        $this->portal->sendCode($cabinet, $pending['phone'], app()->getLocale());

        return redirect()->route('portal.code', $slug)->with('portal_status', __('Un nouveau code a été envoyé.'));
    }

    public function verify(Request $request, string $slug)
    {
        $cabinet = $this->open($request, $slug);
        $pending = $this->pending($request, $cabinet) ?? abort(404);
        $data = $request->validate(['code' => ['required', 'string', 'max:10']]);

        if (! $this->portal->checkCode($cabinet, $pending['phone'], $data['code'])) {
            throw ValidationException::withMessages(['code' => __('Ce code est incorrect.')]);
        }
        $request->session()->forget('portal.pending');
        $request->session()->put("portal.verified.{$cabinet->id}", ['phone' => $pending['phone'], 'until' => now()->addMinutes(self::VERIFIED_MINUTES)->timestamp]);

        if ($pending['purpose'] === 'mine') {
            return redirect()->route('portal.mine', $slug);
        }

        $type = $this->portal->types($cabinet)->firstWhere('id', $pending['type_id']) ?? abort(404);
        try {
            $appointment = $this->portal->book($cabinet, $pending['doctor_id'], $type, CarbonImmutable::parse($pending['start']), $pending['identity']);
        } catch (ValidationException $e) {
            return redirect()->route('portal.book', [$slug, 'medecin' => $pending['doctor_id'], 'type' => $type->id])->withErrors($e->errors());
        }

        return redirect()->route('appointments.answer', [$appointment->reminder_token, 'nouveau' => 1]);
    }

    public function mine(Request $request, string $slug)
    {
        $cabinet = $this->open($request, $slug);
        $verified = $this->verifiedPhone($request, $cabinet);

        return $this->view('portal.mine', $cabinet, [
            'appointments' => $verified ? $this->portal->upcomingFor($cabinet, $verified) : null,
            'booking' => $this->portal->bookingOpen($cabinet),
        ]);
    }

    public function requestMine(Request $request, string $slug)
    {
        $cabinet = $this->open($request, $slug);
        $data = $request->validate(['phone' => ['required', 'string', 'max:30']]);
        $phone = $this->phone($data['phone']);
        $this->portal->sendCode($cabinet, $phone, app()->getLocale());
        $request->session()->put('portal.pending', ['cabinet_id' => $cabinet->id, 'purpose' => 'mine', 'phone' => $phone]);

        return redirect()->route('portal.code', $slug);
    }

    /** PP-02: the slots to move an appointment to, reached from its private link. */
    public function moveForm(Request $request, string $token)
    {
        [$appointment, $cabinet] = $this->movable($request, $token);

        return $this->view('portal.move', $cabinet, [
            'appointment' => $appointment, 'token' => $token,
            'slots' => $this->portal->slots($cabinet, $appointment->doctor_id, $appointment->type, $appointment->id),
        ]);
    }

    public function move(Request $request, string $token)
    {
        [$appointment, $cabinet] = $this->movable($request, $token);
        $data = $request->validate(['start' => ['required', 'date']]);
        $this->portal->move($appointment, CarbonImmutable::parse($data['start'])->utc());

        return redirect()->route('appointments.answer', [$token, 'deplace' => 1]);
    }

    /** @return array{0: Appointment, 1: Cabinet} */
    private function movable(Request $request, string $token): array
    {
        abort_unless(preg_match('/^[A-Za-z0-9]{16}$/', $token) === 1, 404);
        $appointment = Appointment::withoutGlobalScopes()->with(['cabinet', 'type', 'doctor:id,name,title'])->where('reminder_token', $token)->firstOrFail();
        $cabinet = $appointment->cabinet;
        $this->locale($request, $cabinet, Patient::withoutGlobalScopes()->whereKey($appointment->patient_id)->value('preferred_language'));
        abort_unless($cabinet->setting('portal_enabled') && $this->portal->bookingOpen($cabinet) && $appointment->type && $this->portal->changeable($appointment), 404);

        return [$appointment, $cabinet];
    }

    private function open(Request $request, string $slug): Cabinet
    {
        $cabinet = $this->portal->find($slug);
        $this->locale($request, $cabinet);

        return $cabinet;
    }

    private function locale(Request $request, Cabinet $cabinet, ?string $fallback = null): void
    {
        if (in_array($request->query('lang'), ['fr', 'ar'], true)) {
            $request->session()->put('portal.locale', $request->query('lang'));
        }
        app()->setLocale($request->session()->get('portal.locale') ?? $fallback ?? ($cabinet->locale === 'ar' ? 'ar' : 'fr'));
    }

    private function pending(Request $request, Cabinet $cabinet): ?array
    {
        $pending = $request->session()->get('portal.pending');

        return $pending && $pending['cabinet_id'] === $cabinet->id ? $pending : null;
    }

    private function verifiedPhone(Request $request, Cabinet $cabinet): ?string
    {
        $v = $request->session()->get("portal.verified.{$cabinet->id}");

        return $v && $v['until'] > now()->timestamp ? $v['phone'] : null;
    }

    private function phone(string $raw): string
    {
        $phone = Patient::normalizePhone($raw);
        if (! $phone || preg_match('/^\+\d{9,15}$/', $phone) !== 1) {
            throw ValidationException::withMessages(['phone' => __('Indiquez un numéro de téléphone portable valide.')]);
        }

        return $phone;
    }

    private function mask(string $phone): string
    {
        return substr($phone, 0, 4).str_repeat('•', max(0, strlen($phone) - 6)).substr($phone, -2);
    }

    private function assertSlot(Cabinet $cabinet, int $doctorId, AppointmentType $type, CarbonImmutable $start): void
    {
        $day = $start->setTimezone($cabinet->timezone ?: 'Africa/Casablanca')->format('Y-m-d');
        $free = collect($this->portal->slots($cabinet, $doctorId, $type)[$day] ?? [])->contains(fn (CarbonImmutable $s) => $s->eq($start));
        if (! $free) {
            throw ValidationException::withMessages(['start' => __('Ce créneau vient d\'être pris. Choisissez-en un autre.')]);
        }
    }

    private function view(string $name, Cabinet $cabinet, array $data, bool $indexable = false)
    {
        return response()->view($name, $data + ['cabinet' => $cabinet, 'tz' => $cabinet->timezone ?: 'Africa/Casablanca', 'ar' => app()->getLocale() === 'ar'])
            ->header('X-Robots-Tag', $indexable ? 'index, follow' : 'noindex, nofollow')
            ->header('Referrer-Policy', 'no-referrer');
    }
}
