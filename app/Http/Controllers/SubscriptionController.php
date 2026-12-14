<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use App\Models\SubscriptionInvoice;
use App\Services\Audit;
use App\Services\Saas\Payments\PaymentManager;
use App\Services\Saas\SubscriptionService;
use App\Support\CurrentCabinet;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use InvalidArgumentException;

/** SP-04 and SP-05: the cabinet's plan, its GesDoc invoices and their payment. */
class SubscriptionController extends Controller
{
    public function __construct(private CurrentCabinet $current, private SubscriptionService $service) {}

    public function index(PaymentManager $payments)
    {
        $cabinet = $this->current->cabinet()->load(['plan', 'nextPlan']);
        $manage = $this->current->can('settings.write');

        return Inertia::render('subscription/index', [
            'canManage' => $manage,
            'subscription' => [
                'status' => $cabinet->status,
                'plan' => $cabinet->plan?->toOffer(),
                'next_plan' => $cabinet->nextPlan?->only(['id', 'name']),
                'next_cycle' => $cabinet->next_billing_cycle,
                'cycle' => $cabinet->billing_cycle,
                'trial_ends_at' => $cabinet->trial_ends_at?->toIso8601String(),
                'period_ends_at' => $cabinet->period_ends_at?->toIso8601String(),
                'cancelled_at' => $cabinet->cancelled_at?->toIso8601String(),
                'status_changed_at' => $cabinet->status_changed_at?->toIso8601String(),
                'pilot' => $cabinet->plan_id === null,
                'read_only_days' => (int) config('gesdoc.saas.read_only_days'),
                'export_days' => (int) config('gesdoc.saas.export_days'),
            ],
            'usage' => $manage ? $cabinet->usage() + ['storage_limit_mb' => $cabinet->limit('storage_mb'), 'max_users' => $cabinet->limit('max_users'), 'max_doctors' => $cabinet->limit('max_doctors')] : null,
            'plans' => $manage ? Plan::query()->where('public', true)->where('active', true)->orderBy('position')->get()->map->toOffer() : [],
            'invoices' => $manage ? SubscriptionInvoice::query()->latest('id')->limit(36)->get()
                ->map(fn (SubscriptionInvoice $i) => $i->only(['id', 'number', 'label', 'total_cents', 'status', 'payment_method', 'payment_reference']) + [
                    'period_start' => $i->period_start->toDateString(), 'period_end' => $i->period_end->toDateString(),
                    'created_at' => $i->created_at->toIso8601String(), 'paid_at' => $i->paid_at?->toIso8601String(),
                ]) : [],
            'paymentMethods' => $payments->available(),
            'transfer' => config('gesdoc.saas.transfer'),
            'vatRate' => (int) config('gesdoc.saas.vat_rate'),
        ]);
    }

    public function quote(Request $request)
    {
        [$plan, $cycle] = $this->validatedPlan($request);
        $promo = $this->service->hasPaidPeriod($this->current->cabinet()) ? null : $this->service->findPromo($request->input('promo_code'));

        return response()->json($this->service->quote($this->current->cabinet(), $plan, $cycle, $promo));
    }

    public function change(Request $request)
    {
        [$plan, $cycle] = $this->validatedPlan($request);
        $invoice = $this->service->change($this->current->cabinet(), $plan, $cycle, $request->input('promo_code'));
        Inertia::flash('toast', ['type' => 'success', 'message' => $invoice
            ? ($invoice->status === 'paid' ? __('Formule mise à jour.') : __('Facture :n créée : réglez-la pour activer la formule.', ['n' => $invoice->number]))
            : __('Changement enregistré : il prendra effet à la prochaine échéance.')]);

        return back();
    }

    public function pay(Request $request, SubscriptionInvoice $invoice, PaymentManager $payments)
    {
        $data = $request->validate([
            'method' => ['required', 'string', 'in:transfer,card'],
            'reference' => ['required_if:method,transfer', 'nullable', 'string', 'max:100'],
        ]);
        if (! in_array($invoice->status, ['due', 'pending'], true)) {
            throw ValidationException::withMessages(['method' => __('Cette facture n\'est plus à payer.')]);
        }
        try {
            $result = $payments->gateway($data['method'])->start($invoice, $data);
        } catch (InvalidArgumentException) {
            throw ValidationException::withMessages(['method' => __('Ce moyen de paiement n\'est pas encore disponible.')]);
        }
        Audit::log('saas.payment', $invoice, ['method' => $data['method'], 'status' => $result->status]);
        Inertia::flash('toast', ['type' => $result->status === 'failed' ? 'error' : 'success', 'message' => $result->message]);

        return $result->redirect ? Inertia::location($result->redirect) : back();
    }

    public function print(SubscriptionInvoice $invoice)
    {
        return view('print.subscription-invoice', [
            'invoice' => $invoice->load('plan'),
            'cabinet' => $this->current->cabinet(),
            'seller' => config('gesdoc.saas.seller'),
            'vatRate' => (int) config('gesdoc.saas.vat_rate'),
        ]);
    }

    public function cancel()
    {
        $this->service->cancel($this->current->cabinet());
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Résiliation enregistrée. Vos données restent exportables pendant :n jours après la fin de l\'abonnement.', ['n' => config('gesdoc.saas.export_days')])]);

        return back();
    }

    public function resume()
    {
        $this->service->resume($this->current->cabinet());

        return back();
    }

    /** @return array{0:Plan,1:string} */
    private function validatedPlan(Request $request): array
    {
        $data = $request->validate([
            'plan_id' => ['required', 'integer', Rule::exists('plans', 'id')->where('public', true)->where('active', true)],
            'cycle' => ['required', Rule::in(['monthly', 'yearly'])],
            'promo_code' => ['nullable', 'string', 'max:40'],
        ]);

        return [Plan::query()->findOrFail($data['plan_id']), $data['cycle']];
    }
}
