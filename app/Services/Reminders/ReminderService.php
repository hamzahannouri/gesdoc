<?php

namespace App\Services\Reminders;

use App\Models\Appointment;
use App\Models\Cabinet;
use App\Models\FollowUpReminder;
use App\Models\Patient;
use App\Models\ReminderMessage;
use App\Models\SmsCreditMovement;
use App\Services\Audit;
use App\Support\CurrentCabinet;
use App\Support\Sql;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * Section 4.9: appointment reminders the day before and 2 hours before (RA-01),
 * confirm / cancel link (RA-02), cabinet templates in French and Arabic (RA-03),
 * history (RA-04) and follow-up reminders (RA-05).
 */
class ReminderService
{
    /** @var array<string, Channel> */
    private array $channels = [];

    public function __construct(private CurrentCabinet $current) {}

    /** Tests and future providers register their own channel. */
    public function useChannel(string $channel, Channel $driver): void
    {
        $this->channels[$channel] = $driver;
    }

    public function channel(string $channel): Channel
    {
        return $this->channels[$channel] ??= match ($channel) {
            'email' => new MailChannel(__('Rappel de rendez-vous')),
            'sms', 'whatsapp' => match (config("gesdoc.reminders.{$channel}_driver")) {
                'log' => new LogChannel($channel),
                default => throw new InvalidArgumentException("Pilote d'envoi inconnu pour {$channel}"),
            },
            default => throw new InvalidArgumentException("Canal inconnu : {$channel}"),
        };
    }

    /**
     * One pass of the scheduler: every cabinet, every reminder due now.
     *
     * @return array{sent: int, failed: int}
     */
    public function run(?CarbonImmutable $now = null): array
    {
        $now ??= CarbonImmutable::now();
        $totals = ['sent' => 0, 'failed' => 0];

        foreach (Cabinet::query()->whereIn('status', ['active', 'trial'])->get() as $cabinet) {
            $result = $this->current->runAs($cabinet, fn () => $this->runForCabinet($cabinet, $now));
            $totals['sent'] += $result['sent'];
            $totals['failed'] += $result['failed'];
        }

        return $totals;
    }

    /** @return array{sent: int, failed: int} */
    public function runForCabinet(Cabinet $cabinet, CarbonImmutable $now): array
    {
        $counts = ['sent' => 0, 'failed' => 0];
        $count = function (?ReminderMessage $m) use (&$counts) {
            if ($m) {
                $counts[$m->status === 'failed' ? 'failed' : 'sent']++;
            }
        };

        if (! $cabinet->setting('reminders_enabled') || ! $this->inSendingWindow($cabinet, $now)) {
            return $counts;
        }
        $local = $now->setTimezone($cabinet->timezone);

        // RA-01: the day before, from the configured hour.
        if ($local->format('H:i') >= config('gesdoc.reminders.day_before_from')) {
            $tomorrow = $local->addDay()->startOfDay();
            $this->candidates('day_before')
                ->whereBetween('starts_at', [$tomorrow->utc(), $tomorrow->endOfDay()->utc()])
                ->each(fn (Appointment $a) => $count($this->sendForAppointment($a, 'day_before', $now)));
        }

        // RA-01: 2 hours before, unless the appointment was booked less than 2 hours ahead.
        if ($cabinet->setting('reminder_two_hours')) {
            $this->candidates('two_hours')
                ->where('starts_at', '>', $now)
                ->where('starts_at', '<=', $now->addHours(2))
                ->whereRaw('created_at <= '.Sql::minusHours('starts_at', 2))
                ->each(fn (Appointment $a) => $count($this->sendForAppointment($a, 'two_hours', $now)));
        }

        // RA-05: follow-up reminders due today or earlier.
        FollowUpReminder::query()->with('patient')
            ->where('status', 'pending')->where('due_on', '<=', $local->toDateString())
            ->each(fn (FollowUpReminder $f) => $count($this->sendFollowUp($f, $now)));

        return $counts;
    }

    /** RG-RA-03: automatic sends leave between 8:00 and 20:00, Morocco time. */
    public function inSendingWindow(Cabinet $cabinet, CarbonImmutable $now): bool
    {
        $time = $now->setTimezone($cabinet->timezone)->format('H:i');

        return $time >= config('gesdoc.reminders.send_from') && $time < config('gesdoc.reminders.send_until');
    }

    private function candidates(string $kind)
    {
        return Appointment::query()->with('patient')
            ->whereIn('status', ['planned', 'confirmed'])
            ->whereHas('patient', fn ($q) => $q->whereNotNull('consent_reminders_at')->whereNull('archived_at'))
            ->whereNotExists(fn ($q) => $q->select(DB::raw(1))->from('reminder_messages')
                ->whereColumn('reminder_messages.appointment_id', 'appointments.id')->where('kind', $kind)
                // A moved appointment gets its reminders again for the new date.
                ->whereColumn('reminder_messages.appointment_starts_at', 'appointments.starts_at'));
    }

    public function sendForAppointment(Appointment $appointment, string $kind, CarbonImmutable $now): ?ReminderMessage
    {
        $patient = $appointment->patient;
        if (! $patient?->consent_reminders_at) {
            return null; // RG-RA-01
        }
        $cabinet = $this->current->cabinet();
        $appointment->reminder_token ??= $this->newToken();
        $appointment->saveQuietly();

        $start = $appointment->starts_at->setTimezone($cabinet->timezone);
        $body = $this->render($cabinet, $kind, $patient, [
            'date' => $start->format('d/m/Y'),
            'heure' => $start->format('H:i'),
            'lien' => route('appointments.answer', $appointment->reminder_token),
        ]);

        try {
            $message = $this->newMessage($patient, $kind, $body, ['appointment_id' => $appointment->id, 'appointment_starts_at' => $appointment->starts_at]);
        } catch (QueryException) {
            return null; // already sent by a concurrent run (unique appointment + kind + date)
        }

        return $this->deliver($message);
    }

    public function sendFollowUp(FollowUpReminder $followUp, CarbonImmutable $now): ?ReminderMessage
    {
        if (! $followUp->patient?->consent_reminders_at) {
            $followUp->update(['status' => 'cancelled']);

            return null;
        }
        $message = $this->newMessage($followUp->patient, 'follow_up', $this->render($this->current->cabinet(), 'follow_up', $followUp->patient, []), [
            'follow_up_reminder_id' => $followUp->id,
        ]);
        $this->deliver($message);
        $followUp->update(['status' => 'sent', 'sent_at' => $now]);

        return $message;
    }

    /** RA-03: cabinet template in the patient's language, with its variables filled in. */
    public function render(Cabinet $cabinet, string $kind, Patient $patient, array $vars): string
    {
        $lang = $patient->preferred_language === 'ar' ? 'ar' : 'fr';
        $template = (string) $cabinet->setting("reminder_templates.{$kind}.{$lang}");
        $vars += [
            'patient' => $lang === 'ar' && $patient->first_name_ar ? $patient->first_name_ar : $patient->first_name,
            'cabinet' => $cabinet->name,
            'telephone' => (string) $cabinet->phone,
            'date' => '', 'heure' => '', 'lien' => '',
        ];

        return trim(strtr($template, collect($vars)->mapWithKeys(fn ($v, $k) => ['{'.$k.'}' => $v])->all()));
    }

    private function newMessage(Patient $patient, string $kind, string $body, array $attributes): ReminderMessage
    {
        $channel = in_array($patient->reminder_channel, ReminderMessage::CHANNELS, true) ? $patient->reminder_channel : 'sms';
        // Chapter 8.1: the Essentiel plan sends reminders by e-mail only.
        if ($channel !== 'email' && ! ($this->current->cabinet()?->hasFeature('sms_reminders') ?? true)) {
            $channel = 'email';
        }
        $recipient = $channel === 'email' ? $patient->email : $patient->phone;

        return ReminderMessage::create($attributes + [
            'patient_id' => $patient->id,
            'kind' => $kind,
            'channel' => $channel,
            'recipient' => (string) $recipient,
            'body' => $body,
            'status' => 'queued',
        ]);
    }

    public function deliver(ReminderMessage $message): ReminderMessage
    {
        if ($message->recipient === '') {
            $message->update(['status' => 'failed', 'error' => $message->channel === 'email' ? __('Pas d\'adresse e-mail') : __('Pas de numéro de téléphone')]);

            return $message;
        }

        $credits = $message->channel === 'sms' ? self::smsSegments($message->body) : 0;
        if ($credits > 0 && ! $this->takeCredits($credits, $message)) {
            $message->update(['status' => 'failed', 'error' => __('Crédits SMS épuisés')]);

            return $message;
        }

        $driver = $this->channel($message->channel);
        $result = $driver->send($message->recipient, $message->body);

        if ($result->ok) {
            $message->update(['status' => 'sent', 'sent_at' => now(), 'provider' => $driver->name(), 'provider_id' => $result->providerId, 'credits' => $credits]);
        } else {
            if ($credits > 0) {
                $this->addCredits($credits, __('Remboursement d\'un SMS non envoyé'), $message);
            }
            $message->update(['status' => 'failed', 'provider' => $driver->name(), 'error' => $result->error]);
        }

        return $message;
    }

    /** RG-RA-04: SMS are paid from the cabinet's credit balance. */
    private function takeCredits(int $credits, ReminderMessage $message): bool
    {
        return DB::transaction(function () use ($credits, $message) {
            $cabinet = Cabinet::query()->lockForUpdate()->findOrFail($this->current->id());
            if ($cabinet->sms_credits < $credits) {
                return false;
            }
            $cabinet->decrement('sms_credits', $credits);
            SmsCreditMovement::create(['amount' => -$credits, 'balance_after' => $cabinet->sms_credits, 'reason' => __('Rappel SMS'), 'reminder_message_id' => $message->id]);

            return true;
        });
    }

    /**
     * An SMS that belongs to no reminder, such as the portal's confirmation code (RG-PP-01).
     * Paid from the cabinet's credits like a reminder, refunded if the send fails.
     */
    public function sendText(string $phone, string $body, string $reason): SendResult
    {
        $credits = self::smsSegments($body);
        $paid = DB::transaction(function () use ($credits, $reason) {
            $cabinet = Cabinet::query()->lockForUpdate()->findOrFail($this->current->id());
            if ($cabinet->sms_credits < $credits) {
                return false;
            }
            $cabinet->decrement('sms_credits', $credits);
            SmsCreditMovement::create(['amount' => -$credits, 'balance_after' => $cabinet->sms_credits, 'reason' => $reason]);

            return true;
        });
        if (! $paid) {
            return SendResult::failed(__('Crédits SMS épuisés'));
        }
        $result = $this->channel('sms')->send($phone, $body);
        if (! $result->ok) {
            $this->addCredits($credits, __('Remboursement d\'un SMS non envoyé'));
        }

        return $result;
    }

    public function addCredits(int $credits, string $reason, ?ReminderMessage $message = null, ?int $userId = null): int
    {
        return DB::transaction(function () use ($credits, $reason, $message, $userId) {
            $cabinet = Cabinet::query()->lockForUpdate()->findOrFail($this->current->id());
            $cabinet->increment('sms_credits', $credits);
            SmsCreditMovement::create(['amount' => $credits, 'balance_after' => $cabinet->sms_credits, 'reason' => $reason, 'reminder_message_id' => $message?->id, 'user_id' => $userId]);
            if (! $message) {
                Audit::log('sms.credits', $cabinet, ['amount' => $credits, 'balance' => $cabinet->sms_credits]);
            }

            return $cabinet->sms_credits;
        });
    }

    /** Number of SMS parts: 160 / 153 characters in GSM 7-bit, 70 / 67 in Unicode (Arabic). */
    public static function smsSegments(string $body): int
    {
        $gsm = preg_match('/^[A-Za-z0-9 \r\n@£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&\'()*+,\-.\/:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\\\\[~\]|€]*$/u', $body) === 1;
        $length = mb_strlen($body);
        [$single, $multi] = $gsm ? [160, 153] : [70, 67];

        return $length <= $single ? 1 : (int) ceil($length / $multi);
    }

    public function newToken(): string
    {
        do {
            $token = Str::random(16);
        } while (Appointment::withoutGlobalScopes()->where('reminder_token', $token)->exists());

        return $token;
    }
}
