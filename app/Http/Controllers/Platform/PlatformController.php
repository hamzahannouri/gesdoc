<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\Cabinet;
use App\Models\CabinetUsage;
use App\Models\Membership;
use App\Models\Plan;
use App\Models\Subscription;
use App\Services\Audit;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Platform dashboard and plans. The platform admin sees cabinets, subscriptions,
 * accounts and data volumes, never patient data.
 */
class PlatformController extends Controller
{
    public function dashboard(): Response
    {
        $subscriptions = Subscription::query()->with(['plan', 'cabinet:id,name,city'])->get();
        $states = $subscriptions->groupBy(fn (Subscription $s) => $s->paymentState())->map->count();

        // Monthly recurring revenue of paid subscriptions (yearly price spread over 12 months).
        $mrr = $subscriptions->filter(fn (Subscription $s) => $s->paymentState() === 'paid')
            ->sum(fn (Subscription $s) => $s->billing_cycle === 'yearly' ? intdiv($s->plan->price_yearly_cents, 12) : $s->plan->price_monthly_cents);

        $latest = $this->latestUsages();
        $soon = CarbonImmutable::today()->addDays(14);

        return Inertia::render('platform/dashboard', [
            'stats' => [
                'cabinets' => Cabinet::query()->count(),
                'states' => $states,
                'mrr_cents' => $mrr,
                'active_users' => Membership::query()->where('is_active', true)->count(),
                'db_bytes' => (int) $latest->sum('db_bytes'),
                'file_bytes' => (int) $latest->sum('file_bytes'),
                'measured_at' => $latest->max('measured_at')?->toIso8601String(),
            ],
            'attention' => $subscriptions
                ->filter(fn (Subscription $s) => in_array($s->paymentState(), ['unpaid', 'suspended'], true)
                    || ($s->current_period_end->lte($soon) && $s->status !== 'cancelled'))
                ->sortBy('current_period_end')->values()
                ->map(fn (Subscription $s) => [
                    'cabinet_id' => $s->cabinet_id,
                    'cabinet' => $s->cabinet->name,
                    'city' => $s->cabinet->city,
                    'plan' => $s->plan->name,
                    'state' => $s->paymentState(),
                    'period_end' => $s->current_period_end->toDateString(),
                ]),
            'byPlan' => Plan::query()->orderBy('position')->withCount('subscriptions')->get(['id', 'name'])
                ->map(fn (Plan $p) => ['name' => $p->name, 'count' => $p->subscriptions_count]),
            'biggest' => $latest->sortByDesc(fn (CabinetUsage $u) => $u->totalBytes())->take(5)->values()
                ->map(fn (CabinetUsage $u) => ['cabinet_id' => $u->cabinet_id, 'cabinet' => $u->cabinet_name, 'bytes' => $u->totalBytes()]),
        ]);
    }

    public function plans(): Response
    {
        return Inertia::render('platform/plans', [
            'plans' => Plan::query()->orderBy('position')->withCount('subscriptions')->get(),
            'modules' => $this->optionalModules(),
        ]);
    }

    public function savePlan(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'id' => ['nullable', 'integer', 'exists:plans,id'],
            'code' => ['required', 'string', 'max:30', 'regex:/^[a-z0-9_-]+$/', Rule::unique('plans', 'code')->ignore($request->input('id'))],
            'name' => ['required', 'string', 'max:60'],
            'price_monthly_cents' => ['required', 'integer', 'min:0'],
            'price_yearly_cents' => ['required', 'integer', 'min:0'],
            'max_users' => ['nullable', 'integer', 'between:1,500'],
            'storage_limit_mb' => ['nullable', 'integer', 'min:1'],
            'modules' => ['array'],
            'modules.*' => [Rule::in(array_keys(config('saas.modules')))],
            'is_active' => ['boolean'],
        ]);
        $plan = ! empty($data['id']) ? Plan::query()->findOrFail((int) $data['id']) : new Plan(['position' => (int) Plan::query()->max('position') + 1]);
        $plan->fill(collect($data)->except('id')->all() + ['modules' => []])->save();
        Audit::log('platform.plan.save', $plan, ['code' => $plan->code]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Plan enregistré.')]);

        return back();
    }

    /** @return Collection<int, CabinetUsage> */
    private function latestUsages()
    {
        $ids = CabinetUsage::query()->select(DB::raw('max(id) as id'))->groupBy('cabinet_id')->pluck('id');

        return CabinetUsage::query()->whereIn('cabinet_usages.id', $ids)
            ->join('cabinets', 'cabinets.id', '=', 'cabinet_usages.cabinet_id')
            ->get(['cabinet_usages.*', 'cabinets.name as cabinet_name']);
    }

    /** @return list<array{value:string,label:string,available:bool}> */
    public static function optionalModules(): array
    {
        $core = config('saas.core_modules');
        $modules = [];
        foreach (config('saas.modules') as $key => $module) {
            if (! in_array($key, $core, true)) {
                $modules[] = ['value' => (string) $key, 'label' => (string) $module['label'], 'available' => (bool) $module['available']];
            }
        }

        return $modules;
    }
}
