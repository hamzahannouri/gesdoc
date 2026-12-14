<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\Act;
use App\Models\Appointment;
use App\Models\AppointmentType;
use App\Models\AuditLog;
use App\Models\Cabinet;
use App\Models\CabinetConvention;
use App\Models\DoctorSchedule;
use App\Models\DocumentTemplate;
use App\Models\InsuranceOrganism;
use App\Models\Invoice;
use App\Models\Membership;
use App\Models\Patient;
use App\Models\Payment;
use App\Models\User;
use App\Services\Audit;
use App\Services\Reminders\ReminderService;
use App\Support\CurrentCabinet;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** 4.12 Users and cabinet settings (E-10). */
class SettingsController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    public function index(Request $request, ?string $tab = 'cabinet')
    {
        $tab ??= 'cabinet';
        $cabinet = $this->current->cabinet();
        $props = [
            'tab' => $tab,
            'canWrite' => $this->current->can('settings.write'),
            'canManageUsers' => $this->current->can('users.manage'),
            'canExport' => $this->current->can('data.export'),
            'canAudit' => $this->current->can('audit.read'),
        ];

        $props += match ($tab) {
            'cabinet' => ['cabinet' => $cabinet->only(['id', 'name', 'specialty', 'address', 'city', 'phone', 'email', 'inpe', 'ordre_number', 'ice', 'tax_id', 'timezone', 'locale']), 'settings' => $cabinet->allSettings(), 'dictationDriver' => config('gesdoc.dictation.driver')],
            'equipe' => ['members' => Membership::query()->where('cabinet_id', $cabinet->id)->with('user')->orderBy('role')->get()->map(fn (Membership $m) => [
                'id' => $m->id,
                'user_id' => $m->user_id,
                'name' => $m->user->name,
                'title' => $m->user->title,
                'email' => $m->user->email,
                'phone' => $m->user->phone,
                'role' => $m->role,
                'role_label' => $m->roleEnum()->label(),
                'is_active' => $m->is_active,
                'offline_allowed' => $m->offline_allowed,
                'clinical_access_until' => $m->clinical_access_until?->toIso8601String(),
                'color' => $m->color,
                'two_factor' => $m->user->two_factor_confirmed_at !== null,
                'is_me' => $m->user_id === auth()->id(),
            ]), 'roles' => Role::options()],
            'horaires' => [
                'doctors' => $cabinet->doctors()->get()->map(fn ($d) => ['id' => $d->id, 'name' => $d->displayName()]),
                'schedules' => DoctorSchedule::query()->orderBy('weekday')->orderBy('starts_at')->get(['id', 'doctor_id', 'weekday', 'starts_at', 'ends_at']),
                'types' => AppointmentType::query()->orderBy('position')->get(),
            ],
            'actes' => ['acts' => Act::query()->orderBy('kind')->orderBy('label')->get(), 'kinds' => Act::KINDS],
            'modeles' => ['templates' => DocumentTemplate::query()->orderBy('type')->orderBy('name')->get(), 'variables' => DocumentTemplate::VARIABLES, 'types' => DocumentTemplate::TYPES],
            'journal' => ['logs' => $this->current->can('audit.read')
                ? AuditLog::query()->where('cabinet_id', $cabinet->id)->with('user:id,name')
                    ->when($request->query('action'), fn ($q, $a) => $q->where('action', 'like', $a.'%'))
                    ->orderByDesc('id')->paginate(50)->withQueryString()
                    ->through(fn (AuditLog $l) => ['id' => $l->id, 'action' => $l->action, 'user' => $l->user?->name, 'subject_type' => class_basename((string) $l->subject_type), 'subject_id' => $l->subject_id, 'meta' => $l->meta, 'ip' => $l->ip_address, 'created_at' => $l->created_at->toIso8601String()])
                : null, 'chainValid' => $this->current->can('audit.read') ? Audit::verifyChain() === null : null],
            'conventions' => [
                'organisms' => InsuranceOrganism::options(),
                'conventions' => CabinetConvention::query()->get(['id', 'insurance_organism_id', 'rate', 'active', 'notes']),
            ],
            'rappels' => ReminderController::settingsProps($this->current, app(ReminderService::class)),
            'analyses' => LabController::settingsProps() + ['canEditLab' => $this->current->can('clinical.write')],
            'portail' => $this->portalProps($cabinet),
            'export' => [],
            default => abort(404),
        };

        return Inertia::render('cabinet-settings/index', $props);
    }

    public function updateCabinet(Request $request)
    {
        $cabinet = $this->current->cabinet();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'specialty' => ['nullable', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email'],
            'inpe' => ['nullable', 'string', 'max:30'],
            'ordre_number' => ['nullable', 'string', 'max:30'],
            'ice' => ['nullable', 'string', 'max:30'],
            'tax_id' => ['nullable', 'string', 'max:30'],
            'locale' => ['required', Rule::in(['fr', 'ar'])],
            'settings' => ['array'],
            'settings.no_show_threshold' => ['integer', 'between:1,20'],
            'settings.session_timeout_minutes' => ['integer', 'between:15,60'],
            'settings.consultation_edit_hours' => ['integer', 'between:1,72'],
            'settings.collaborators_see_all_patients' => ['boolean'],
            'settings.dictation_enabled' => ['boolean'],
            'settings.assistant_discount_cap_cents' => ['integer', 'min:0'],
            'settings.vat_mode' => [Rule::in(['exempt', 'standard'])],
            'settings.vaccine_booster_days' => ['integer', 'between:7,3650'],
            'settings.opening_time' => ['date_format:H:i'],
            'settings.closing_time' => ['date_format:H:i'],
        ]);
        $settings = array_replace($cabinet->settings ?? [], $data['settings'] ?? []);
        unset($data['settings']);
        $cabinet->update([...$data, 'settings' => $settings]);
        Audit::log('settings.cabinet', $cabinet, ['fields' => array_keys($data), 'settings' => array_keys($settings)]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Paramètres enregistrés.')]);

        return back();
    }

    /** AG-03: weekly working hours of a doctor. */
    public function updateSchedule(Request $request, User $doctor)
    {
        abort_unless($this->current->cabinet()->doctors()->where('users.id', $doctor->id)->exists(), 404);
        $data = $request->validate([
            'slots' => ['present', 'array', 'max:30'],
            'slots.*.weekday' => ['required', 'integer', 'between:1,7'],
            'slots.*.starts_at' => ['required', 'date_format:H:i'],
            'slots.*.ends_at' => ['required', 'date_format:H:i', 'after:slots.*.starts_at'],
        ]);
        DB::transaction(function () use ($doctor, $data) {
            DoctorSchedule::query()->where('doctor_id', $doctor->id)->delete();
            foreach ($data['slots'] as $slot) {
                DoctorSchedule::create(['doctor_id' => $doctor->id] + $slot);
            }
        });
        Audit::log('settings.schedule', $doctor, ['slots' => count($data['slots'])]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Horaires enregistrés.')]);

        return back();
    }

    public function saveAppointmentType(Request $request)
    {
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'name' => ['required', 'string', 'max:100'],
            'duration_minutes' => ['required', 'integer', 'between:5,240'],
            'color' => ['required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'active' => ['boolean'],
            'online' => ['boolean'],
        ]);
        $type = ! empty($data['id']) ? AppointmentType::query()->findOrFail($data['id']) : new AppointmentType(['position' => (int) AppointmentType::query()->max('position') + 1]);
        $type->fill(collect($data)->except('id')->all())->save();
        Audit::log('settings.appointment_type', $type);

        return back();
    }

    /** 4.14: words that cannot be used as a portal address. */
    public const RESERVED_SLUGS = ['admin', 'api', 'app', 'console', 'gesdoc', 'login', 'portail', 'rdv', 'support', 'www'];

    private function portalProps(Cabinet $cabinet): array
    {
        return [
            'portal' => [
                'slug' => $cabinet->slug,
                'url' => $cabinet->slug ? route('portal.show', $cabinet->slug) : null,
                'portal_enabled' => (bool) $cabinet->setting('portal_enabled'),
                'portal_booking' => (bool) $cabinet->setting('portal_booking'),
                'portal_days_ahead' => (int) $cabinet->setting('portal_days_ahead'),
                'portal_min_notice_hours' => (int) $cabinet->setting('portal_min_notice_hours'),
                'portal_change_hours' => (int) $cabinet->setting('portal_change_hours'),
                'portal_message' => $cabinet->setting('portal_message'),
                'portal_map_url' => $cabinet->setting('portal_map_url'),
                'portal_code_template' => $cabinet->setting('portal_code_template'),
            ],
            'types' => AppointmentType::query()->orderBy('position')->get(['id', 'name', 'duration_minutes', 'active', 'online']),
            'hasSchedules' => DoctorSchedule::query()->exists(),
        ];
    }

    /** 4.14: patient portal settings (PP-01 to PP-05). */
    public function savePortal(Request $request)
    {
        $cabinet = $this->current->cabinet();
        $data = $request->validate([
            'slug' => ['nullable', 'required_if:portal_enabled,true', 'string', 'min:3', 'max:60', 'regex:/^[a-z0-9]+(-[a-z0-9]+)*$/',
                Rule::notIn(self::RESERVED_SLUGS), Rule::unique('cabinets', 'slug')->ignore($cabinet->id)],
            'portal_enabled' => ['boolean'],
            'portal_booking' => ['boolean'],
            'portal_days_ahead' => ['required', 'integer', 'between:1,90'],
            'portal_min_notice_hours' => ['required', 'integer', 'between:0,72'],
            'portal_change_hours' => ['required', 'integer', 'between:0,168'],
            'portal_message' => ['nullable', 'string', 'max:500'],
            'portal_map_url' => ['nullable', 'url:https', 'max:500'],
            'portal_code_template.fr' => ['required', 'string', 'max:160', 'regex:/\{code\}/'],
            'portal_code_template.ar' => ['required', 'string', 'max:160', 'regex:/\{code\}/'],
        ], [
            'slug.regex' => __('Utilisez des lettres minuscules sans accents, des chiffres et des tirets.'),
            'slug.not_in' => __('Cette adresse est réservée. Choisissez-en une autre.'),
            'slug.unique' => __('Cette adresse est déjà prise par un autre cabinet.'),
            'portal_code_template.*.regex' => __('Le message doit contenir {code}.'),
        ]);

        $settings = collect($data)->except('slug')->all();
        $cabinet->forceFill(['slug' => $data['slug'] ?: null, 'settings' => array_replace($cabinet->settings ?? [], $settings)])->save();
        Audit::log('settings.portal', $cabinet, ['enabled' => (bool) ($data['portal_enabled'] ?? false), 'booking' => (bool) ($data['portal_booking'] ?? false)]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Paramètres enregistrés.')]);

        return back();
    }

    /** FA-06, RG-FA-07: catalog of acts with price range. */
    public function saveAct(Request $request)
    {
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'code' => ['required', 'string', 'max:20'],
            'label' => ['required', 'string', 'max:150'],
            'kind' => ['required', Rule::in(Act::KINDS)],
            'key_letter' => ['nullable', 'string', 'max:10'],
            'coefficient' => ['nullable', 'numeric', 'min:0', 'max:9999'],
            'price_cents' => ['required', 'integer', 'min:0'],
            'min_price_cents' => ['nullable', 'integer', 'min:0', 'lte:price_cents'],
            'max_price_cents' => ['nullable', 'integer', 'gte:price_cents'],
            'active' => ['boolean'],
        ]);
        $exists = Act::query()->where('code', $data['code'])->when($data['id'] ?? null, fn ($q, $id) => $q->where('id', '!=', $id))->exists();
        if ($exists) {
            throw ValidationException::withMessages(['code' => __('Ce code existe déjà.')]);
        }
        $act = ! empty($data['id']) ? Act::query()->findOrFail($data['id']) : new Act;
        $before = $act->price_cents;
        $act->fill(collect($data)->except('id')->all())->save();
        Audit::log('settings.act', $act, ['price_from' => $before, 'price_to' => $act->price_cents]);

        return back();
    }

    /** AM-03: conventions for tiers payant, one per organism. */
    public function saveConvention(Request $request)
    {
        $data = $request->validate([
            'insurance_organism_id' => ['required', 'integer', Rule::exists('insurance_organisms', 'id')->where('active', true)],
            'rate' => ['required', 'integer', 'min:1', 'max:100'],
            'active' => ['boolean'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);
        $convention = CabinetConvention::query()->firstOrNew(['insurance_organism_id' => $data['insurance_organism_id']]);
        $convention->fill($data)->save();
        Audit::log('settings.convention', $convention, ['rate' => $convention->rate, 'active' => $convention->active]);

        return back();
    }

    /** CE-03: templates with variables. */
    public function saveTemplate(Request $request)
    {
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'type' => ['required', Rule::in(DocumentTemplate::TYPES)],
            'code' => ['required', 'string', 'max:50'],
            'name' => ['required', 'string', 'max:150'],
            'language' => ['required', Rule::in(['fr', 'ar'])],
            'body' => ['required', 'string', 'max:20000'],
            'requires_rest_days' => ['boolean'],
            'active' => ['boolean'],
        ]);
        $template = ! empty($data['id']) ? DocumentTemplate::query()->findOrFail($data['id']) : new DocumentTemplate;
        $template->fill(collect($data)->except('id')->all())->save();
        Audit::log('settings.template', $template);

        return back();
    }

    /** RG-ACC-01: named accounts; the new member sets a password from an emailed link. */
    public function invite(Request $request)
    {
        $cabinet = $this->current->cabinet();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'title' => ['nullable', 'string', 'max:20'],
            'role' => ['required', Rule::enum(Role::class)],
            'specialty' => ['nullable', 'string', 'max:100'],
            'inpe' => ['nullable', 'string', 'max:30'],
            'ordre_number' => ['nullable', 'string', 'max:30'],
        ]);
        if ($data['role'] === Role::Titulaire->value && $this->current->role() !== Role::Titulaire) {
            abort(403);
        }

        $this->checkSeats($data['role']);

        $user = User::query()->where('email', mb_strtolower($data['email']))->first();
        if ($user && Membership::query()->where('cabinet_id', $cabinet->id)->where('user_id', $user->id)->exists()) {
            throw ValidationException::withMessages(['email' => __('Cette personne fait déjà partie de l\'équipe.')]);
        }

        DB::transaction(function () use (&$user, $data, $cabinet) {
            if (! $user) {
                $user = User::create([
                    'name' => $data['name'],
                    'email' => mb_strtolower($data['email']),
                    'phone' => $data['phone'] ?? null,
                    'title' => $data['title'] ?? null,
                    'specialty' => $data['specialty'] ?? null,
                    'inpe' => $data['inpe'] ?? null,
                    'ordre_number' => $data['ordre_number'] ?? null,
                    'password' => Str::password(32),
                    'locale' => $cabinet->locale ?? 'fr',
                    'current_cabinet_id' => $cabinet->id,
                ]);
                $user->forceFill(['email_verified_at' => now()])->save();
            }
            Membership::create([
                'cabinet_id' => $cabinet->id,
                'user_id' => $user->id,
                'role' => $data['role'],
                'is_active' => true,
                'color' => in_array($data['role'], ['titulaire', 'collaborateur'], true) ? '#2563eb' : null,
            ]);
        });

        // Password set through the standard reset link (mail driver = log in the demo).
        Password::sendResetLink(['email' => $user->email]);
        Audit::log('member.invite', $user, ['role' => $data['role']]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Invitation envoyée à :e.', ['e' => $user->email])]);

        return back();
    }

    public function updateMember(Request $request, Membership $membership)
    {
        abort_unless($membership->cabinet_id === $this->current->id(), 404);
        $data = $request->validate([
            'role' => ['sometimes', Rule::enum(Role::class)],
            'is_active' => ['sometimes', 'boolean'],
            'offline_allowed' => ['sometimes', 'boolean'],
            'clinical_access_hours' => ['sometimes', 'nullable', 'integer', 'between:0,720'],
            'color' => ['sometimes', 'nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
        ]);
        if ($membership->user_id === auth()->id() && (isset($data['role']) || ($data['is_active'] ?? true) === false)) {
            throw ValidationException::withMessages(['role' => __('Vous ne pouvez pas modifier votre propre rôle ni vous désactiver.')]);
        }
        if (($data['role'] ?? null) === Role::Titulaire->value && $this->current->role() !== Role::Titulaire) {
            abort(403);
        }

        // Chapter 8.1: reactivating someone or making them a doctor takes a seat of the plan.
        $becomesDoctor = in_array($data['role'] ?? $membership->role, ['titulaire', 'collaborateur'], true);
        if (($data['is_active'] ?? null) === true && ! $membership->is_active) {
            $this->checkSeats($data['role'] ?? $membership->role);
        } elseif ($membership->is_active && $becomesDoctor && ! in_array($membership->role, ['titulaire', 'collaborateur'], true)) {
            $this->checkSeats($data['role'], countUser: false);
        }

        $changes = collect($data)->except('clinical_access_hours')->all();
        if (array_key_exists('clinical_access_hours', $data)) {
            // RG-ACC-03: delegation by a doctor, limited in time and traced.
            abort_unless($this->current->role()?->isDoctor(), 403);
            $changes['clinical_access_until'] = $data['clinical_access_hours'] ? now()->addHours($data['clinical_access_hours']) : null;
            $changes['clinical_access_granted_by'] = $data['clinical_access_hours'] ? auth()->id() : null;
        }
        $membership->update($changes);

        // RG-ACC-05: deactivation ends open sessions.
        if (($data['is_active'] ?? true) === false) {
            DB::table('sessions')->where('user_id', $membership->user_id)->delete();
        }
        Audit::log('member.update', $membership->user, ['changes' => array_keys($changes), 'role' => $membership->role]);

        return back();
    }

    /** Chapter 8.1: users and doctors included in the cabinet's plan. */
    private function checkSeats(string $role, bool $countUser = true): void
    {
        $cabinet = $this->current->cabinet();
        $usage = $cabinet->usage();
        $maxUsers = $cabinet->limit('max_users');
        $maxDoctors = $cabinet->limit('max_doctors');
        if ($countUser && $maxUsers !== null && $usage['users'] >= $maxUsers) {
            throw ValidationException::withMessages(['email' => __('Votre formule comprend :n utilisateurs. Passez à une formule supérieure pour en ajouter.', ['n' => $maxUsers])]);
        }
        if (in_array($role, ['titulaire', 'collaborateur'], true) && $maxDoctors !== null && $usage['doctors'] >= $maxDoctors) {
            throw ValidationException::withMessages(['role' => __('Votre formule comprend :n médecin(s). Passez à une formule supérieure pour en ajouter.', ['n' => $maxDoctors])]);
        }
    }

    /** Data export (cabinet owns its data): zip of CSV files. */
    public function export()
    {
        $cabinet = $this->current->cabinet();
        $dir = storage_path('app/private/exports');
        @mkdir($dir, 0700, true);
        $path = $dir.'/gesdoc-export-'.$cabinet->id.'-'.now()->format('Ymd-His').'.zip';
        $zip = new \ZipArchive;
        $zip->open($path, \ZipArchive::CREATE | \ZipArchive::OVERWRITE);

        $csv = function (string $name, array $header, iterable $rows) use ($zip) {
            $h = fopen('php://temp', 'r+');
            fwrite($h, "\xEF\xBB\xBF");
            fputcsv($h, $header, ';');
            foreach ($rows as $row) {
                fputcsv($h, $row, ';');
            }
            rewind($h);
            $zip->addFromString($name, stream_get_contents($h));
            fclose($h);
        };

        $csv('patients.csv', ['dossier', 'nom', 'prenom', 'sexe', 'naissance', 'cin', 'telephone', 'ville', 'couverture', 'archive'],
            Patient::query()->orderBy('file_number')->cursor()->map(fn ($p) => [$p->file_number, $p->last_name, $p->first_name, $p->sex, $p->birth_date?->toDateString(), $p->cin, $p->phone, $p->city, $p->coverage_type, $p->archived_at ? 'oui' : 'non']));
        $csv('rendez-vous.csv', ['id', 'debut', 'fin', 'medecin', 'dossier', 'statut', 'motif'],
            Appointment::query()->with(['doctor', 'patient'])->orderBy('starts_at')->cursor()->map(fn ($a) => [$a->id, local_dt($a->starts_at, 'Y-m-d H:i'), local_dt($a->ends_at, 'Y-m-d H:i'), $a->doctor?->name, $a->patient?->file_number, $a->status, $a->reason]));
        $csv('notes-honoraires.csv', ['numero', 'date', 'dossier', 'sous_total', 'remise', 'total', 'statut'],
            Invoice::query()->with('patient')->orderBy('issued_at')->cursor()->map(fn ($i) => [$i->number, local_dt($i->issued_at, 'Y-m-d'), $i->patient?->file_number, $i->subtotal_cents / 100, $i->discount_cents / 100, $i->total_cents / 100, $i->status]));
        $csv('paiements.csv', ['date', 'note', 'montant', 'mode', 'reference', 'regularisation'],
            Payment::query()->with('invoice')->orderBy('paid_at')->cursor()->map(fn ($p) => [local_dt($p->paid_at, 'Y-m-d H:i'), $p->invoice?->number, $p->amount_cents / 100, $p->method, $p->reference, $p->is_regularization ? 'oui' : 'non']));
        $zip->close();
        Audit::log('data.export', $cabinet);

        return response()->download($path)->deleteFileAfterSend();
    }
}
