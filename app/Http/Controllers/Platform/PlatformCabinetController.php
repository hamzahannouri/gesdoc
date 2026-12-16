<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\Cabinet;
use App\Models\CabinetUsage;
use App\Models\Membership;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Services\Audit;
use App\Services\CabinetProvisioner;
use App\Services\UsageMeter;
use App\Support\Sql;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Cabinets seen from the platform: administrative identity, subscription, payments,
 * modules, member accounts and data volume. No patient data is read here.
 */
class PlatformCabinetController extends Controller
{
    public function index(Request $request): Response
    {
        $state = $request->query('etat');
        $cabinets = Cabinet::query()
            ->with(['subscription.plan', 'latestUsage'])
            ->withCount(['memberships as active_users' => fn ($q) => $q->where('is_active', true)])
            ->when($request->string('q')->trim()->toString(), fn ($q, string $term) => $q->where(fn ($w) => $w->where('name', Sql::ilike(), "%{$term}%")->orWhere('city', Sql::ilike(), "%{$term}%")))
            ->orderBy('name')
            ->get()
            ->map(fn (Cabinet $c) => $this->row($c))
            ->when($state, fn ($rows) => $rows->where('state', $state))
            ->values();

        return Inertia::render('platform/cabinets/index', [
            'cabinets' => $cabinets,
            'filters' => ['q' => $request->query('q'), 'etat' => $state],
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('platform/cabinets/create', [
            'plans' => Plan::query()->where('is_active', true)->orderBy('position')->get(['id', 'name', 'max_users', 'price_monthly_cents', 'price_yearly_cents', 'modules']),
            'metiers' => $this->metiers(),
            'modules' => PlatformController::optionalModules(),
            'trialDays' => (int) config('saas.trial_days'),
        ]);
    }

    public function store(Request $request, CabinetProvisioner $provisioner): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'city' => ['nullable', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:150'],
            'metier' => ['required', Rule::in(array_keys(config('saas.metiers')))],
            'extra_modules' => ['array'],
            'extra_modules.*' => [Rule::in(array_keys(config('saas.modules')))],
            'plan_id' => ['required', 'integer', Rule::exists('plans', 'id')->where('is_active', true)],
            'billing_cycle' => ['required', Rule::in(Subscription::CYCLES)],
            'trial_days' => ['nullable', 'integer', 'between:0,90'],
            'owner_name' => ['required', 'string', 'max:150'],
            'owner_title' => ['nullable', 'string', 'max:20'],
            'owner_email' => ['required', 'email', 'max:150'],
            'owner_phone' => ['nullable', 'string', 'max:30'],
        ]);
        $text = fn (string $key): ?string => $request->filled($key) ? $request->string($key)->toString() : null;
        $cabinet = $provisioner->create([
            'name' => $request->string('name')->toString(),
            'city' => $text('city'),
            'phone' => $text('phone'),
            'email' => $text('email'),
            'metier' => $request->string('metier')->toString(),
            'extra_modules' => array_values(array_map('strval', $request->array('extra_modules'))),
            'plan_id' => $request->integer('plan_id'),
            'billing_cycle' => $request->string('billing_cycle')->toString(),
            'trial_days' => $request->filled('trial_days') ? $request->integer('trial_days') : null,
            'owner_name' => $request->string('owner_name')->toString(),
            'owner_title' => $text('owner_title'),
            'owner_email' => $request->string('owner_email')->toString(),
            'owner_phone' => $text('owner_phone'),
        ]);
        Audit::log('platform.cabinet.create', $cabinet, ['metier' => $cabinet->metier, 'plan_id' => $data['plan_id']], cabinetId: $cabinet->id);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Cabinet créé. Un lien pour choisir le mot de passe a été envoyé à :e.', ['e' => $data['owner_email']])]);

        return redirect()->route('platform.cabinets.show', $cabinet);
    }

    public function show(Cabinet $cabinet): Response
    {
        $cabinet->load(['subscription.plan', 'subscription.payments.recorder:id,name']);
        $subscription = $cabinet->subscription;

        return Inertia::render('platform/cabinets/show', [
            'cabinet' => [
                ...$cabinet->only(['id', 'name', 'city', 'address', 'phone', 'email', 'metier', 'locale']),
                'metier_label' => $cabinet->metierLabel(),
                'extra_modules' => $cabinet->extra_modules ?? [],
                'modules' => $cabinet->modules(),
                'created_at' => $cabinet->created_at?->toIso8601String(),
                'active_users' => $cabinet->activeUsersCount(),
                'max_users' => $cabinet->maxUsers(),
                'login_url' => $cabinet->loginUrl(),
            ],
            'subscription' => $subscription ? [
                'plan_id' => $subscription->plan_id,
                'plan' => $subscription->plan->name,
                'billing_cycle' => $subscription->billing_cycle,
                'status' => $subscription->status,
                'state' => $subscription->paymentState(),
                'access' => $subscription->accessLevel(),
                'started_on' => $subscription->started_on->toDateString(),
                'current_period_end' => $subscription->current_period_end->toDateString(),
                'grace_ends_on' => $subscription->graceEndsOn()->toDateString(),
                'grace_days' => $subscription->grace_days,
                'notes' => $subscription->notes,
                'price_cents' => $subscription->plan->priceFor($subscription->billing_cycle),
                'storage_limit_mb' => $subscription->plan->storage_limit_mb,
                'payments' => $subscription->payments->map(fn ($p) => [
                    'id' => $p->id,
                    'amount_cents' => $p->amount_cents,
                    'paid_on' => $p->paid_on->toDateString(),
                    'method' => $p->method,
                    'reference' => $p->reference,
                    'period_start' => $p->period_start->toDateString(),
                    'period_end' => $p->period_end->toDateString(),
                    'recorded_by' => $p->recorder?->name,
                ]),
            ] : null,
            // Staff accounts only (identity, role, last sign-in). No patient data.
            'members' => Membership::query()->where('cabinet_id', $cabinet->id)->with('user')->orderBy('role')->get()->map(fn (Membership $m) => [
                'user_id' => $m->user_id,
                'name' => $m->user->displayName(),
                'email' => $m->user->email,
                'role' => $m->role,
                'role_label' => $m->roleEnum()->label(),
                'is_active' => $m->is_active,
                'two_factor' => $m->user->two_factor_confirmed_at !== null,
                'last_login_at' => $m->user->last_login_at?->toIso8601String(),
            ]),
            'usages' => CabinetUsage::query()->where('cabinet_id', $cabinet->id)->orderByDesc('measured_at')->limit(30)->get()
                ->map(fn (CabinetUsage $u) => [
                    'measured_at' => $u->measured_at->toIso8601String(),
                    'db_bytes' => (int) $u->db_bytes,
                    'file_bytes' => (int) $u->file_bytes,
                    'patients_count' => $u->patients_count,
                    'consultations_count' => $u->consultations_count,
                    'documents_count' => $u->documents_count,
                ]),
            'plans' => Plan::query()->orderBy('position')->get(['id', 'name', 'max_users', 'price_monthly_cents', 'price_yearly_cents', 'modules']),
            'metiers' => $this->metiers(),
            'modules' => PlatformController::optionalModules(),
            'statuses' => Subscription::STATUSES,
            'methods' => Subscription::METHODS,
        ]);
    }

    public function update(Request $request, Cabinet $cabinet): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'city' => ['nullable', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:150'],
            'metier' => ['required', Rule::in(array_keys(config('saas.metiers')))],
            'extra_modules' => ['array'],
            'extra_modules.*' => [Rule::in(array_keys(config('saas.modules')))],
        ]);
        $cabinet->update($data + ['extra_modules' => []]);
        Audit::log('platform.cabinet.update', $cabinet, ['fields' => array_keys($data)], cabinetId: $cabinet->id);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Cabinet enregistré.')]);

        return back();
    }

    public function updateSubscription(Request $request, Cabinet $cabinet): RedirectResponse
    {
        $data = $request->validate([
            'plan_id' => ['required', 'integer', 'exists:plans,id'],
            'billing_cycle' => ['required', Rule::in(Subscription::CYCLES)],
            'status' => ['required', Rule::in(Subscription::STATUSES)],
            'current_period_end' => ['required', 'date'],
            'grace_days' => ['nullable', 'integer', 'between:0,60'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $subscription = $cabinet->subscription ?? new Subscription(['cabinet_id' => $cabinet->id, 'started_on' => CarbonImmutable::today()]);
        $before = $subscription->only(['plan_id', 'billing_cycle', 'status', 'current_period_end']);
        $subscription->fill($data)->save();

        // A smaller plan does not deactivate anyone: the cabinet just cannot add accounts
        // until it is back under the limit.
        Audit::log('platform.subscription.update', $subscription, ['before' => $before, 'after' => $subscription->only(array_keys($before))], cabinetId: $cabinet->id);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Abonnement enregistré.')]);

        return back();
    }

    /** Payment received (transfer, cash, cheque, card): extends the subscription by one period. */
    public function recordPayment(Request $request, Cabinet $cabinet): RedirectResponse
    {
        $subscription = $cabinet->subscription()->with('plan')->firstOrFail();
        $data = $request->validate([
            'amount_cents' => ['required', 'integer', 'min:1'],
            'paid_on' => ['required', 'date', 'before_or_equal:today'],
            'method' => ['required', Rule::in(Subscription::METHODS)],
            'reference' => ['nullable', 'string', 'max:100'],
        ]);

        DB::transaction(function () use ($subscription, $cabinet, $data, $request) {
            // The new period follows the current one; after a long gap it starts today.
            $today = CarbonImmutable::today();
            $start = $subscription->current_period_end->addDay();
            if ($start->lt($today->subDays($subscription->graceDays()))) {
                $start = $today;
            }
            $end = $subscription->periodEndFrom($start);

            $subscription->payments()->create([
                'cabinet_id' => $cabinet->id,
                'amount_cents' => $data['amount_cents'],
                'paid_on' => $data['paid_on'],
                'method' => $data['method'],
                'reference' => $data['reference'] ?? null,
                'period_start' => $start,
                'period_end' => $end,
                'recorded_by' => $request->user()->id,
            ]);
            $subscription->update([
                'current_period_end' => $end,
                'status' => in_array($subscription->status, ['trial', 'cancelled'], true) ? 'active' : $subscription->status,
            ]);
            Audit::log('platform.subscription.payment', $subscription, ['amount_cents' => $data['amount_cents'], 'period_end' => $end->toDateString()], cabinetId: $cabinet->id);
        });
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Paiement enregistré.')]);

        return back();
    }

    public function measure(Cabinet $cabinet, UsageMeter $meter): RedirectResponse
    {
        $meter->measure($cabinet);

        return back();
    }

    /** Forgotten password: sends the standard reset link to the member's own email. */
    public function sendResetLink(Cabinet $cabinet, User $user): RedirectResponse
    {
        abort_unless(Membership::query()->where('cabinet_id', $cabinet->id)->where('user_id', $user->id)->exists(), 404);
        abort_if($user->is_super_admin, 403);
        $status = Password::sendResetLink(['email' => $user->email]);
        Audit::log('platform.member.reset_link', $user, ['status' => $status], cabinetId: $cabinet->id);
        Inertia::flash('toast', $status === Password::RESET_LINK_SENT
            ? ['type' => 'success', 'message' => __('Lien envoyé à :e.', ['e' => $user->email])]
            : ['type' => 'error', 'message' => __($status)]);

        return back();
    }

    /** @return array<string,mixed> */
    private function row(Cabinet $c): array
    {
        $s = $c->subscription;

        return [
            'id' => $c->id,
            'name' => $c->name,
            'city' => $c->city,
            'metier' => $c->metierLabel(),
            'plan' => $s?->plan?->name,
            'billing_cycle' => $s?->billing_cycle,
            'state' => $s?->paymentState() ?? 'none',
            'period_end' => $s?->current_period_end?->toDateString(),
            'active_users' => $c->active_users,
            'max_users' => $s?->plan?->max_users,
            'bytes' => $c->latestUsage?->totalBytes(),
            'patients_count' => $c->latestUsage?->patients_count,
            'created_at' => $c->created_at?->toIso8601String(),
        ];
    }

    /** @return list<array{value:string,label:string,modules:list<string>}> */
    private function metiers(): array
    {
        $metiers = [];
        foreach (config('saas.metiers') as $key => $metier) {
            $metiers[] = ['value' => (string) $key, 'label' => (string) $metier['label'], 'modules' => array_values($metier['modules'])];
        }

        return $metiers;
    }
}
