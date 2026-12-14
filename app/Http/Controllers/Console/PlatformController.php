<?php

namespace App\Http\Controllers\Console;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\Cabinet;
use App\Models\Plan;
use App\Models\SubscriptionInvoice;
use App\Services\Audit;
use App\Services\Saas\SubscriptionService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** SP-03, SP-07 and SP-08: accounts, indicators and announcements for GesDoc staff. */
class PlatformController extends Controller
{
    public function __construct(private SubscriptionService $service) {}

    public function index(Request $request)
    {
        $status = $request->query('statut');
        $search = trim((string) $request->query('q'));
        $members = DB::table('memberships')->where('is_active', true)->selectRaw('cabinet_id, count(*) as users, sum(case when role in (\'titulaire\', \'collaborateur\') then 1 else 0 end) as doctors')->groupBy('cabinet_id');
        $storage = DB::table('patient_files')->whereNull('deleted_at')->selectRaw('cabinet_id, sum(size) as bytes')->groupBy('cabinet_id');
        $sms = DB::table('sms_credit_movements')->where('amount', '<', 0)->where('created_at', '>=', now()->startOfMonth())->selectRaw('cabinet_id, -sum(amount) as used')->groupBy('cabinet_id');

        $cabinets = Cabinet::query()->with('plan:id,name,code')
            ->leftJoinSub($members, 'm', 'm.cabinet_id', '=', 'cabinets.id')
            ->leftJoinSub($storage, 's', 's.cabinet_id', '=', 'cabinets.id')
            ->leftJoinSub($sms, 'x', 'x.cabinet_id', '=', 'cabinets.id')
            ->when($status, fn ($q) => $q->where('cabinets.status', $status))
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w->where('cabinets.name', 'ilike', "%{$search}%")->orWhere('cabinets.city', 'ilike', "%{$search}%")->orWhere('cabinets.email', 'ilike', "%{$search}%")))
            ->select('cabinets.*', DB::raw('coalesce(m.users, 0) as users_count'), DB::raw('coalesce(m.doctors, 0) as doctors_count'),
                DB::raw('coalesce(s.bytes, 0) as storage_bytes'), DB::raw('coalesce(x.used, 0) as sms_month'))
            ->orderByDesc('cabinets.created_at')
            ->paginate(30)->withQueryString()
            ->through(fn (Cabinet $c) => [
                'id' => $c->id, 'name' => $c->name, 'city' => $c->city, 'email' => $c->email, 'phone' => $c->phone,
                'status' => $c->status, 'plan' => $c->plan?->name, 'plan_id' => $c->plan_id, 'cycle' => $c->billing_cycle,
                'trial_ends_at' => $c->trial_ends_at?->toIso8601String(), 'period_ends_at' => $c->period_ends_at?->toIso8601String(),
                'cancelled_at' => $c->cancelled_at?->toIso8601String(), 'status_changed_at' => $c->status_changed_at?->toIso8601String(),
                'created_at' => $c->created_at->toIso8601String(),
                'users' => (int) $c->users_count, 'doctors' => (int) $c->doctors_count, 'storage_bytes' => (int) $c->storage_bytes,
                'storage_limit_mb' => $c->limit('storage_mb'), 'max_users' => $c->limit('max_users'),
                'sms_month' => (int) $c->sms_month, 'sms_credits' => (int) $c->sms_credits,
            ]);

        return Inertia::render('console/index', [
            'indicators' => $this->service->indicators(),
            'cabinets' => $cabinets,
            'filters' => ['statut' => $status, 'q' => $search],
            'plans' => Plan::query()->orderBy('position')->get(['id', 'name', 'monthly_price_cents']),
            'pending' => SubscriptionInvoice::query()->with('cabinet:id,name')->whereIn('status', ['due', 'pending'])->latest('id')->limit(50)->get()
                ->map(fn (SubscriptionInvoice $i) => $i->only(['id', 'number', 'label', 'total_cents', 'status', 'payment_reference']) + [
                    'cabinet' => $i->cabinet?->name, 'created_at' => $i->created_at->toIso8601String(),
                ]),
            'announcements' => Announcement::query()->latest('starts_at')->limit(20)->get(),
        ]);
    }

    public function suspend(Request $request, Cabinet $cabinet)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']]);
        $this->service->suspend($cabinet, $data['reason']);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Cabinet suspendu.')]);

        return back();
    }

    public function reactivate(Cabinet $cabinet)
    {
        $this->service->reactivate($cabinet);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Cabinet réactivé.')]);

        return back();
    }

    /** A plan on quote (cabinet groupé) or the pilot's conditions are set by hand. */
    public function assignPlan(Request $request, Cabinet $cabinet)
    {
        $data = $request->validate([
            'plan_id' => ['nullable', 'integer', 'exists:plans,id'],
            'period_ends_at' => ['nullable', 'date', 'after:today'],
        ]);
        $cabinet->forceFill([
            'plan_id' => $data['plan_id'] ?? null,
            'period_ends_at' => $data['period_ends_at'] ?? $cabinet->period_ends_at,
            'next_plan_id' => null, 'next_billing_cycle' => null,
            'status' => 'active', 'status_changed_at' => now(), 'cancelled_at' => null,
        ])->save();
        Audit::log('console.assign_plan', $cabinet, ['plan_id' => $cabinet->plan_id, 'until' => $data['period_ends_at'] ?? null], $cabinet->id);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Formule attribuée.')]);

        return back();
    }

    /** SP-05: GesDoc staff confirm a transfer once it shows on the bank statement. */
    public function markPaid(Request $request, SubscriptionInvoice $invoice)
    {
        $data = $request->validate(['reference' => ['nullable', 'string', 'max:100']]);
        $this->service->markPaid($invoice, $invoice->payment_method ?? 'transfer', $data['reference'] ?? null);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Paiement enregistré.')]);

        return back();
    }

    public function voidInvoice(SubscriptionInvoice $invoice)
    {
        abort_unless(in_array($invoice->status, ['due', 'pending'], true), 422);
        $invoice->update(['status' => 'void']);
        Audit::log('console.invoice_void', $invoice, ['number' => $invoice->number], $invoice->cabinet_id);

        return back();
    }

    public function saveAnnouncement(Request $request)
    {
        $data = $request->validate([
            'id' => ['nullable', 'integer', 'exists:announcements,id'],
            'level' => ['required', Rule::in(Announcement::LEVELS)],
            'message_fr' => ['required', 'string', 'max:500'],
            'message_ar' => ['nullable', 'string', 'max:500'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
        ]);
        $announcement = ! empty($data['id']) ? Announcement::query()->findOrFail($data['id']) : new Announcement(['created_by' => auth()->id()]);
        $announcement->fill(collect($data)->except('id')->all())->save();
        Audit::log('console.announcement', $announcement, ['level' => $announcement->level]);

        return back();
    }

    public function destroyAnnouncement(Announcement $announcement)
    {
        $announcement->delete();
        Audit::log('console.announcement_delete', null, ['id' => $announcement->id]);

        return back();
    }
}
