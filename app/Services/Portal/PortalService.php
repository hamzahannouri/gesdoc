<?php

namespace App\Services\Portal;

use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\Cabinet;
use App\Models\DoctorSchedule;
use App\Models\Patient;
use App\Models\User;
use App\Services\AgendaService;
use App\Services\Audit;
use App\Services\Reminders\ReminderService;
use App\Services\Sequence;
use App\Support\CurrentCabinet;
use App\Support\Sql;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

/**
 * Section 4.14: what the public portal of a cabinet may show and do.
 * RG-PP-01: the phone number is confirmed by an SMS code, and no medical data is shown:
 * only dates, times, the doctor's name and the cabinet's public details.
 */
class PortalService
{
    public const CODE_MINUTES = 10;

    public const CODE_ATTEMPTS = 5;

    public function __construct(private CurrentCabinet $current) {}

    /** The cabinet behind a public address, or 404 when its page is closed. */
    public function find(string $slug): Cabinet
    {
        abort_unless(preg_match('/^[a-z0-9-]{3,60}$/', $slug) === 1, 404);
        $this->current->clear();
        $cabinet = Cabinet::query()->where('slug', $slug)->first();
        abort_unless($cabinet && $cabinet->setting('portal_enabled') && ! in_array($cabinet->status, ['suspended', 'closed'], true), 404);

        return $cabinet;
    }

    public function bookingOpen(Cabinet $cabinet): bool
    {
        return (bool) $cabinet->setting('portal_booking') && ! $cabinet->isReadOnly();
    }

    /** @return Collection<int, User> doctors who have working hours */
    public function doctors(Cabinet $cabinet): Collection
    {
        return $this->current->runAs($cabinet, function () use ($cabinet) {
            $withHours = DoctorSchedule::query()->distinct()->pluck('doctor_id');

            return $cabinet->doctors()->whereIn('users.id', $withHours)->get();
        });
    }

    /** @return Collection<int, AppointmentType> */
    public function types(Cabinet $cabinet): Collection
    {
        return $this->current->runAs($cabinet, fn () => AppointmentType::query()->where('active', true)->where('online', true)->orderBy('position')->get());
    }

    /** Opening hours per doctor and weekday, in local time, for the public page. */
    public function hours(Cabinet $cabinet): array
    {
        return $this->current->runAs($cabinet, fn () => DoctorSchedule::query()->orderBy('weekday')->orderBy('starts_at')->get()
            ->groupBy('doctor_id')
            ->map(fn ($rows) => $rows->groupBy('weekday')->map(fn ($day) => $day->map(fn ($s) => substr($s->starts_at, 0, 5).' – '.substr($s->ends_at, 0, 5))->implode(', '))->all())
            ->all());
    }

    /** @return array<string, list<CarbonImmutable>> */
    public function slots(Cabinet $cabinet, int $doctorId, AppointmentType $type, ?int $ignoreAppointmentId = null): array
    {
        $from = CarbonImmutable::now()->addHours((int) $cabinet->setting('portal_min_notice_hours'));

        return $this->current->runAs($cabinet, fn () => (new AgendaService($cabinet))
            ->freeSlots($doctorId, $type->duration_minutes, $from, max(1, min(90, (int) $cabinet->setting('portal_days_ahead'))), $ignoreAppointmentId));
    }

    /** RG-PP-01: sends a 6-digit code. At most 3 codes per number and per hour. */
    public function sendCode(Cabinet $cabinet, string $phone, string $locale): void
    {
        $limiter = 'portal-sms:'.$cabinet->id.':'.$phone;
        if (RateLimiter::tooManyAttempts($limiter, 3)) {
            throw ValidationException::withMessages(['phone' => __('Trop de codes envoyés à ce numéro. Réessayez dans une heure ou appelez le cabinet.')]);
        }
        RateLimiter::hit($limiter, 3600);

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        Cache::put($this->codeKey($cabinet, $phone), ['hash' => $this->hash($code), 'attempts' => 0], now()->addMinutes(self::CODE_MINUTES));

        $template = $cabinet->setting('portal_code_template.'.$locale) ?: $cabinet->setting('portal_code_template.fr');
        $body = strtr($template, ['{code}' => $code, '{cabinet}' => $cabinet->name]);
        $result = $this->current->runAs($cabinet, fn () => app(ReminderService::class)->sendText($phone, $body, __('Code du portail patient')));
        if (! $result->ok) {
            Cache::forget($this->codeKey($cabinet, $phone));
            throw ValidationException::withMessages(['phone' => __('Le code n\'a pas pu être envoyé. Appelez le cabinet pour prendre rendez-vous.')]);
        }
    }

    public function checkCode(Cabinet $cabinet, string $phone, string $code): bool
    {
        $key = $this->codeKey($cabinet, $phone);
        $stored = Cache::get($key);
        if (! $stored) {
            throw ValidationException::withMessages(['code' => __('Ce code a expiré. Demandez-en un nouveau.')]);
        }
        if (hash_equals($stored['hash'], $this->hash(trim($code)))) {
            Cache::forget($key);

            return true;
        }
        if (++$stored['attempts'] >= self::CODE_ATTEMPTS) {
            Cache::forget($key);
            throw ValidationException::withMessages(['code' => __('Trop d\'essais. Demandez un nouveau code.')]);
        }
        Cache::put($key, $stored, now()->addMinutes(self::CODE_MINUTES));

        return false;
    }

    /**
     * PP-01: books a slot that is still free. The patient is found by phone and name, or created
     * with the identity given online (the cabinet completes the file at the first visit).
     *
     * @param  array{last_name:string, first_name:string, sex:string, phone:string, reminders:bool, locale:string}  $identity
     */
    public function book(Cabinet $cabinet, int $doctorId, AppointmentType $type, CarbonImmutable $start, array $identity): Appointment
    {
        return $this->current->runAs($cabinet, fn () => DB::transaction(function () use ($cabinet, $doctorId, $type, $start, $identity) {
            Sql::lockForTransaction($doctorId, 'users', $doctorId);
            $this->assertFree($cabinet, $doctorId, $type, $start);

            $patient = $this->matchPatient($identity);
            if (! $patient) {
                $patient = new Patient([
                    'last_name' => mb_strtoupper(trim($identity['last_name'])),
                    'first_name' => trim($identity['first_name']),
                    'sex' => $identity['sex'],
                    'phone' => $identity['phone'],
                    'preferred_language' => $identity['locale'],
                    'consent_data_at' => now(),
                ]);
                $patient->file_number = Sequence::nextFormatted($cabinet->id, 'patient', '', 5);
                $patient->save();
                Audit::log('portal.patient_created', $patient);
            }
            if ($identity['reminders'] && ! $patient->consent_reminders_at) {
                $patient->forceFill(['consent_reminders_at' => now(), 'reminder_channel' => 'sms'])->save();
            }

            $appointment = Appointment::create([
                'doctor_id' => $doctorId,
                'patient_id' => $patient->id,
                'appointment_type_id' => $type->id,
                'starts_at' => $start,
                'ends_at' => $start->addMinutes($type->duration_minutes),
                'status' => 'planned',
                'source' => 'online',
                'reminder_token' => app(ReminderService::class)->newToken(),
            ]);
            Audit::log('portal.appointment_booked', $appointment, ['starts_at' => $start->toIso8601String()]);

            return $appointment;
        }));
    }

    /** PP-02: moves an appointment to another free slot of the same doctor. */
    public function move(Appointment $appointment, CarbonImmutable $start): void
    {
        $cabinet = $appointment->cabinet;
        $this->current->runAs($cabinet, fn () => DB::transaction(function () use ($cabinet, $appointment, $start) {
            Sql::lockForTransaction($appointment->doctor_id, 'users', $appointment->doctor_id);
            $type = $appointment->type ?? throw ValidationException::withMessages(['start' => __('Ce rendez-vous se déplace par téléphone.')]);
            $this->assertFree($cabinet, $appointment->doctor_id, $type, $start, $appointment->id);
            $from = $appointment->starts_at;
            $appointment->update([
                'starts_at' => $start,
                'ends_at' => $start->addMinutes($type->duration_minutes),
                'status' => 'planned',
                'patient_answered_at' => now(),
                'moved_at' => now(),
            ]);
            Audit::log('portal.appointment_moved', $appointment, ['from' => $from->toIso8601String(), 'to' => $start->toIso8601String()]);
        }));
    }

    /** Moving or cancelling online stops some hours before the appointment. */
    public function changeable(Appointment $appointment): bool
    {
        return in_array($appointment->status, ['planned', 'confirmed'], true)
            && $appointment->starts_at->gt(now()->addHours((int) $appointment->cabinet->setting('portal_change_hours')));
    }

    /** @return Collection<int, Appointment> upcoming appointments of the patients behind a confirmed number */
    public function upcomingFor(Cabinet $cabinet, string $phone): Collection
    {
        return $this->current->runAs($cabinet, function () use ($phone) {
            $patients = Patient::query()->whereNull('archived_at')->where('phone', $phone)->pluck('id');
            $appointments = Appointment::query()->with(['doctor:id,name,title', 'patient:id,first_name'])
                ->whereIn('patient_id', $patients)->whereIn('status', ['planned', 'confirmed'])
                ->where('starts_at', '>', now())->orderBy('starts_at')->get();
            $reminders = app(ReminderService::class);
            $appointments->whereNull('reminder_token')->each(fn (Appointment $a) => $a->forceFill(['reminder_token' => $reminders->newToken()])->save());

            return $appointments;
        });
    }

    private function assertFree(Cabinet $cabinet, int $doctorId, AppointmentType $type, CarbonImmutable $start, ?int $ignore = null): void
    {
        $day = $start->setTimezone($cabinet->timezone ?: 'Africa/Casablanca')->format('Y-m-d');
        $free = collect($this->slots($cabinet, $doctorId, $type, $ignore)[$day] ?? [])->contains(fn (CarbonImmutable $s) => $s->eq($start));
        if (! $free) {
            throw ValidationException::withMessages(['start' => __('Ce créneau vient d\'être pris. Choisissez-en un autre.')]);
        }
    }

    private function matchPatient(array $identity): ?Patient
    {
        $norm = fn (string $v) => mb_strtolower(trim($v));

        return Patient::query()->whereNull('archived_at')->where('phone', $identity['phone'])->get()
            ->first(fn (Patient $p) => $norm($p->last_name) === $norm($identity['last_name']) && $norm($p->first_name) === $norm($identity['first_name']));
    }

    private function codeKey(Cabinet $cabinet, string $phone): string
    {
        return 'portal-code:'.$cabinet->id.':'.hash('sha256', $phone);
    }

    private function hash(string $code): string
    {
        return hash_hmac('sha256', $code, (string) config('app.key'));
    }
}
