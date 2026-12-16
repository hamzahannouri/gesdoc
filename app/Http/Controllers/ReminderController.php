<?php

namespace App\Http\Controllers;

use App\Models\FollowUpReminder;
use App\Models\Patient;
use App\Models\ReminderMessage;
use App\Models\SmsCreditMovement;
use App\Services\Audit;
use App\Services\Reminders\ReminderService;
use App\Support\CurrentCabinet;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** RA-04 history of reminders, RA-05 follow-up reminders, RA-03 templates, RG-RA-04 SMS credits. */
class ReminderController extends Controller
{
    public function __construct(private CurrentCabinet $current, private ReminderService $reminders) {}

    public function index(Request $request)
    {
        $status = $request->query('statut', 'all');
        $cabinet = $this->current->cabinet();

        return Inertia::render('reminders/index', [
            'status' => $status,
            'messages' => ReminderMessage::query()
                ->with('patient:id,first_name,last_name,file_number', 'appointment:id,starts_at')
                ->when($status !== 'all', fn ($q) => $q->where('status', $status))
                ->orderByDesc('id')->paginate(30)->withQueryString()
                ->through(fn (ReminderMessage $m) => [
                    'id' => $m->id,
                    'patient' => $m->patient->only(['id', 'full_name', 'file_number']),
                    'kind' => $m->kind,
                    'channel' => $m->channel,
                    'recipient' => $m->recipient,
                    'status' => $m->status,
                    'error' => $m->error,
                    'credits' => $m->credits,
                    'appointment_at' => $m->appointment?->starts_at?->toIso8601String(),
                    'created_at' => $m->created_at->toIso8601String(),
                ]),
            'counts' => ReminderMessage::query()->where('created_at', '>=', now()->subDays(30))
                ->selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status'),
            'followUps' => FollowUpReminder::query()->with('patient:id,first_name,last_name,file_number', 'doctor:id,name,title')
                ->whereIn('status', ['pending', 'sent'])->orderBy('due_on')->limit(100)->get()
                ->map(fn (FollowUpReminder $f) => [
                    'id' => $f->id,
                    'patient' => $f->patient->only(['id', 'full_name', 'file_number']),
                    'doctor' => $f->doctor?->displayName(),
                    'due_on' => $f->due_on->toDateString(),
                    'subject' => $f->subject,
                    'status' => $f->status,
                    'consent' => $f->patient->consent_reminders_at !== null,
                ]),
            'smsCredits' => $cabinet->sms_credits,
            'enabled' => (bool) $cabinet->setting('reminders_enabled'),
            'canWrite' => $this->current->can('agenda.write'),
            'doctors' => $cabinet->doctors()->get()->map(fn ($d) => ['id' => $d->id, 'name' => $d->displayName()]),
        ]);
    }

    public function storeFollowUp(Request $request)
    {
        $data = $request->validate([
            'patient_id' => ['required', 'integer'],
            'due_on' => ['required', 'date', 'after_or_equal:today'],
            'subject' => ['required', 'string', 'max:255'],
            'doctor_id' => ['nullable', 'integer'],
        ]);
        $patient = Patient::query()->findOrFail($data['patient_id']);
        if ($data['doctor_id'] ?? null) {
            abort_unless($this->current->cabinet()->doctors()->whereKey($data['doctor_id'])->exists(), 422);
        } elseif ($this->current->can('consult.perform')) {
            $data['doctor_id'] = auth()->id();
        }
        $followUp = FollowUpReminder::create($data + ['created_by' => auth()->id(), 'status' => 'pending']);
        Audit::log('follow_up.create', $followUp, ['due_on' => $data['due_on']]);
        Inertia::flash('toast', ['type' => $patient->consent_reminders_at ? 'success' : 'warning', 'message' => $patient->consent_reminders_at
            ? __('Rappel de suivi programmé.')
            : __('Rappel programmé, mais le patient n\'a pas donné son accord pour les rappels : il ne partira pas.')]);

        return back();
    }

    public function updateFollowUp(Request $request, FollowUpReminder $followUp)
    {
        $data = $request->validate(['status' => ['required', Rule::in(['booked', 'cancelled'])]]);
        $followUp->update($data);
        Audit::log('follow_up.'.$data['status'], $followUp);

        return back();
    }

    /** Settings tab "Rappels": RA-01 switches and RA-03 templates. */
    public function saveSettings(Request $request)
    {
        $cabinet = $this->current->cabinet();
        $rules = ['reminders_enabled' => ['boolean'], 'reminder_two_hours' => ['boolean']];
        foreach (ReminderMessage::KINDS as $kind) {
            foreach (['fr', 'ar'] as $lang) {
                $rules["reminder_templates.{$kind}.{$lang}"] = ['required', 'string', 'max:480'];
            }
        }
        $data = $request->validate($rules);

        foreach (['day_before', 'two_hours'] as $kind) {
            foreach (['fr', 'ar'] as $lang) {
                if (! str_contains($data['reminder_templates'][$kind][$lang], '{lien}')) {
                    throw ValidationException::withMessages(["reminder_templates.{$kind}.{$lang}" => __('Le message doit contenir {lien} pour que le patient puisse confirmer ou annuler.')]);
                }
            }
        }

        $cabinet->update(['settings' => array_replace($cabinet->settings ?? [], $data)]);
        Audit::log('settings.reminders', $cabinet);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Paramètres enregistrés.')]);

        return back();
    }

    /** Settings tab data. */
    public static function settingsProps(CurrentCabinet $current, ReminderService $reminders): array
    {
        $cabinet = $current->cabinet();

        return [
            'reminderSettings' => [
                'reminders_enabled' => (bool) $cabinet->setting('reminders_enabled'),
                'reminder_two_hours' => (bool) $cabinet->setting('reminder_two_hours'),
                'reminder_templates' => $cabinet->setting('reminder_templates'),
            ],
            'smsCredits' => $cabinet->sms_credits,
            'creditMovements' => SmsCreditMovement::query()->orderByDesc('id')->limit(10)->get(['id', 'amount', 'balance_after', 'reason', 'created_at']),
            'sendingWindow' => [config('gesdoc.reminders.send_from'), config('gesdoc.reminders.send_until')],
            'sampleLink' => url('/r/AbCdEfGh12345678'),
            'cabinetName' => $cabinet->name,
        ];
    }
}
