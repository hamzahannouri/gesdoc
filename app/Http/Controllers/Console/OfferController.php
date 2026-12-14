<?php

namespace App\Http\Controllers\Console;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\PromoCode;
use App\Services\Audit;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** SP-06: plans, prices, quotas and promo codes, without code changes. */
class OfferController extends Controller
{
    public function index()
    {
        return Inertia::render('console/offers', [
            'plans' => Plan::query()->orderBy('position')->get()->map->toOffer(),
            'promos' => PromoCode::query()->latest('id')->get(),
            'features' => Plan::FEATURES,
        ]);
    }

    public function savePlan(Request $request)
    {
        $data = $request->validate([
            'id' => ['nullable', 'integer', 'exists:plans,id'],
            'code' => ['required', 'string', 'max:30', 'regex:/^[a-z0-9_-]+$/', Rule::unique('plans', 'code')->ignore($request->input('id'))],
            'name' => ['required', 'string', 'max:100'],
            'monthly_price_cents' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'max_doctors' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'max_users' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'sms_per_month' => ['required', 'integer', 'min:0', 'max:100000'],
            'storage_mb' => ['nullable', 'integer', 'min:100', 'max:10000000'],
            'features' => ['array'],
            'features.*' => [Rule::in(Plan::FEATURES)],
            'public' => ['boolean'],
            'active' => ['boolean'],
            'position' => ['integer', 'min:0', 'max:100'],
        ], ['code.regex' => __('Code en minuscules, chiffres, tiret ou tiret bas.')]);
        $plan = ! empty($data['id']) ? Plan::query()->findOrFail($data['id']) : new Plan;
        $before = $plan->monthly_price_cents;
        $plan->fill(collect($data)->except('id')->all() + ['features' => []])->save();
        Audit::log('console.plan', $plan, ['code' => $plan->code, 'price_from' => $before, 'price_to' => $plan->monthly_price_cents]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Formule enregistrée. Les nouveaux prix s\'appliquent aux prochaines factures.')]);

        return back();
    }

    public function savePromo(Request $request)
    {
        $request->merge(['code' => mb_strtoupper(trim((string) $request->input('code')))]);
        $data = $request->validate([
            'id' => ['nullable', 'integer', 'exists:promo_codes,id'],
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Z0-9_-]+$/', Rule::unique('promo_codes', 'code')->ignore($request->input('id'))],
            'percent_off' => ['required', 'integer', 'between:1,100'],
            'months' => ['required', 'integer', 'between:1,12'],
            'max_uses' => ['nullable', 'integer', 'min:1'],
            'expires_on' => ['nullable', 'date'],
            'active' => ['boolean'],
        ], ['code.regex' => __('Code en majuscules, chiffres, tiret ou tiret bas.')]);
        $promo = ! empty($data['id']) ? PromoCode::query()->findOrFail($data['id']) : new PromoCode;
        $promo->fill(collect($data)->except('id')->all())->save();
        Audit::log('console.promo', $promo, ['code' => $promo->code, 'percent' => $promo->percent_off]);

        return back();
    }
}
