<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\CabinetConvention;
use App\Models\CashSession;
use App\Models\Consultation;
use App\Models\CreditNote;
use App\Models\Invoice;
use App\Models\Patient;
use App\Models\Payment;
use App\Models\PerformedAct;
use App\Services\Audit;
use App\Services\Sequence;
use App\Support\CurrentCabinet;
use App\Support\Sql;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** 4.7 Billing, payments and cash desk (E-08). */
class BillingController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    public function index()
    {
        $tz = $this->current->cabinet()->timezone;
        $dayStart = CarbonImmutable::now($tz)->startOfDay()->utc();
        $session = CashSession::current();

        // Patients with acts waiting to be billed (FA-01).
        $toBill = PerformedAct::query()->unbilled()->with('patient:id,first_name,last_name,file_number', 'doctor:id,name,title')
            ->orderBy('performed_at')->get()->groupBy('patient_id')
            ->map(fn ($acts) => [
                'patient' => $acts->first()->patient->only(['id', 'file_number', 'full_name']),
                'doctor' => $acts->first()->doctor?->displayName(),
                'count' => $acts->count(),
                'total_cents' => $acts->sum(fn ($a) => $a->totalCents()),
                'since' => $acts->first()->performed_at->toIso8601String(),
            ])->values();

        // RG-CO-03: consultations closed without any act.
        $freeAlerts = Consultation::query()->where('free_of_charge_alert', true)->where('closed_at', '>=', $dayStart->subDays(7))
            ->with('patient:id,first_name,last_name,file_number', 'doctor:id,name,title')->latest('closed_at')->get()
            ->map(fn ($c) => ['id' => $c->id, 'patient' => $c->patient->only(['id', 'full_name', 'file_number']), 'doctor' => $c->doctor?->displayName(), 'closed_at' => $c->closed_at->toIso8601String()]);

        $unpaid = $this->invoiceScope()->whereIn('status', ['unpaid', 'partial'])->with('patient:id,first_name,last_name,file_number')
            ->latest('issued_at')->limit(50)->get()->map(fn (Invoice $i) => $this->serializeInvoice($i));

        return Inertia::render('billing/index', [
            'session' => $session ? $this->serializeSession($session) : null,
            'toBill' => $toBill,
            'freeAlerts' => $freeAlerts,
            'unpaid' => $unpaid,
            'todayPayments' => $session ? $session->payments()->with('invoice.patient:id,first_name,last_name')->latest('paid_at')->get()
                ->map(fn (Payment $p) => [
                    'id' => $p->id, 'amount_cents' => $p->amount_cents, 'method' => $p->method, 'reference' => $p->reference,
                    'is_regularization' => $p->is_regularization, 'paid_at' => $p->paid_at->toIso8601String(),
                    'invoice' => $p->invoice?->number, 'patient' => $p->invoice?->patient?->full_name,
                ]) : [],
            'recentSessions' => CashSession::query()->whereNotNull('closed_at')->latest('closed_at')->limit(10)->get()
                ->map(fn (CashSession $s) => $this->serializeSession($s)),
        ]);
    }

    public function invoices(Request $request)
    {
        $invoices = $this->invoiceScope()
            ->with('patient:id,first_name,last_name,file_number')
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($request->query('tiers'), fn ($q, $c) => $c === 'all' ? $q->whereNotNull('claim_status') : $q->where('claim_status', $c))
            ->when($request->query('q'), fn ($q, $term) => $q->where(fn ($w) => $w->where('number', Sql::ilike(), '%'.$term.'%')
                ->orWhereHas('patient', fn ($p) => $p->search($term))))
            ->with('organism:id,name')->latest('issued_at')->paginate(30)->withQueryString()
            ->through(fn (Invoice $i) => $this->serializeInvoice($i));

        return Inertia::render('billing/invoices', [
            'invoices' => $invoices,
            'filters' => $request->only(['status', 'q', 'tiers']),
            'claimTotals' => $this->invoiceScope()->whereIn('claim_status', ['to_send', 'sent'])->where('status', '!=', 'cancelled')
                ->selectRaw('claim_status, count(*) as n, sum(organism_share_cents) as cents')->groupBy('claim_status')->get()
                ->mapWithKeys(fn ($r) => [$r->claim_status => ['count' => (int) $r->n, 'cents' => (int) $r->cents]]),
        ]);
    }

    /** FA-01: what the patient owes when leaving. */
    public function checkout(Patient $patient)
    {
        $acts = PerformedAct::query()->unbilled()->where('patient_id', $patient->id)->with('doctor:id,name,title')
            ->orderBy('performed_at')->get();
        $open = $patient->invoices()->whereIn('status', ['unpaid', 'partial'])->latest('issued_at')->get();
        $membership = $this->current->membership();

        return Inertia::render('billing/checkout', [
            'patient' => $patient->only(['id', 'file_number', 'full_name', 'phone', 'coverage_type', 'coverage_organism', 'coverage_number']),
            'convention' => ($c = CabinetConvention::activeFor($patient->insurance_organism_id)) ? ['organism' => $c->organism->name, 'rate' => $c->rate] : null,
            'acts' => $acts->map(fn ($a) => ConsultationController::serializeAct($a) + ['doctor' => $a->doctor?->displayName(), 'performed_at' => $a->performed_at->toIso8601String()]),
            'openInvoices' => $open->map(fn (Invoice $i) => $this->serializeInvoice($i)),
            'session' => ($s = CashSession::current()) ? $this->serializeSession($s) : null,
            'discountCapCents' => $membership->can('billing.approve_discount') ? null : (int) $this->current->cabinet()->setting('assistant_discount_cap_cents', 5000),
            'methods' => Payment::METHODS,
        ]);
    }

    /** FA-02, FA-03, RG-FA-01, RG-FA-02. */
    public function storeInvoice(Request $request, Patient $patient)
    {
        $data = $request->validate([
            'act_ids' => ['required', 'array', 'min:1'],
            'act_ids.*' => ['integer'],
            'discount_cents' => ['nullable', 'integer', 'min:0'],
            'discount_reason' => ['nullable', 'string', 'max:255'],
            'payments' => ['nullable', 'array', 'max:5'],
            'payments.*.amount_cents' => ['required', 'integer', 'min:1'],
            'payments.*.method' => ['required', Rule::in(Payment::METHODS)],
            'payments.*.reference' => ['nullable', 'string', 'max:100'],
            'third_party' => ['boolean'],
        ]);

        $acts = PerformedAct::query()->unbilled()->where('patient_id', $patient->id)->whereIn('id', $data['act_ids'])->get();
        if ($acts->count() !== count(array_unique($data['act_ids']))) {
            throw ValidationException::withMessages(['act_ids' => __('Certains actes sont déjà facturés ou annulés.')]);
        }

        $subtotal = $acts->sum(fn ($a) => $a->totalCents());
        $discount = (int) ($data['discount_cents'] ?? 0);
        $approvedBy = null;
        if ($discount > 0) {
            if (empty($data['discount_reason'])) {
                throw ValidationException::withMessages(['discount_reason' => __('Une remise ou une gratuité exige un motif.')]);
            }
            if ($discount > $subtotal) {
                throw ValidationException::withMessages(['discount_cents' => __('La remise dépasse le montant des actes.')]);
            }
            $cap = (int) $this->current->cabinet()->setting('assistant_discount_cap_cents', 5000);
            if ($this->current->can('billing.approve_discount')) {
                $approvedBy = auth()->id();
            } elseif ($discount > $cap) {
                throw ValidationException::withMessages(['discount_cents' => __('Au-delà de :cap, la remise doit être validée par le médecin.', ['cap' => mad($cap)])]);
            }
        }
        $total = $subtotal - $discount;

        // AM-03: tiers payant needs an active convention with the patient's organism.
        $convention = null;
        $organismShare = 0;
        if (! empty($data['third_party'])) {
            $convention = CabinetConvention::activeFor($patient->insurance_organism_id);
            if (! $convention) {
                throw ValidationException::withMessages(['third_party' => __('Pas de convention active avec l\'organisme du patient : le tiers payant n\'est pas possible.')]);
            }
            if (empty($patient->coverage_number)) {
                throw ValidationException::withMessages(['third_party' => __('Renseignez le numéro d\'immatriculation du patient avant le tiers payant.')]);
            }
            $organismShare = (int) round($total * $convention->rate / 100);
        }

        $paymentsTotal = collect($data['payments'] ?? [])->sum('amount_cents');
        if ($paymentsTotal > $total - $organismShare) {
            throw ValidationException::withMessages(['payments' => __('Le montant encaissé dépasse le total.')]);
        }
        $session = CashSession::current();
        if ($paymentsTotal > 0 && ! $session) {
            throw ValidationException::withMessages(['payments' => __('Ouvrez la caisse avant d\'encaisser.')]);
        }

        $invoice = DB::transaction(function () use ($patient, $acts, $subtotal, $discount, $total, $data, $approvedBy, $session, $convention, $organismShare) {
            $invoice = Invoice::create([
                'patient_id' => $patient->id,
                'doctor_id' => $acts->first()->doctor_id,
                'number' => Sequence::nextFormatted($this->current->id(), 'invoice', 'NH'),
                'issued_at' => now(),
                'subtotal_cents' => $subtotal,
                'discount_cents' => $discount,
                'discount_reason' => $discount > 0 ? $data['discount_reason'] : null,
                'discount_approved_by' => $approvedBy,
                'total_cents' => $total,
                'organism_share_cents' => $organismShare,
                'insurance_organism_id' => $convention?->insurance_organism_id,
                'organism_rate' => $convention?->rate,
                'claim_status' => $convention ? 'to_send' : null,
                'status' => 'unpaid',
                'created_by' => auth()->id(),
            ]);
            foreach ($acts as $act) {
                $invoice->lines()->create([
                    'performed_act_id' => $act->id,
                    'code' => $act->code,
                    'label' => $act->label,
                    'quantity' => $act->quantity,
                    'unit_price_cents' => $act->unit_price_cents,
                    'total_cents' => $act->totalCents(),
                ]);
                $act->update(['invoice_id' => $invoice->id]);
            }
            foreach ($data['payments'] ?? [] as $p) {
                $this->recordPayment($invoice, $session, $p);
            }
            $invoice->refreshStatus();

            // Free-of-charge alert is resolved once the consultation is billed.
            Consultation::query()->whereIn('id', $acts->pluck('consultation_id'))->update(['free_of_charge_alert' => false]);

            return $invoice;
        });
        Audit::log('invoice.create', $invoice, ['number' => $invoice->number, 'total_cents' => $total, 'discount_cents' => $discount, 'organism_share_cents' => $organismShare]);

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Note d\'honoraires :n émise.', ['n' => $invoice->number])]);
        Inertia::flash('print_url', route('invoices.print', $invoice));

        return redirect()->route('billing.checkout', $patient);
    }

    /** FA-02: one or several payments, always in an open cash session (RG-FA-05). */
    public function pay(Request $request, Invoice $invoice)
    {
        $data = $request->validate([
            'amount_cents' => ['required', 'integer', 'min:1'],
            'method' => ['required', Rule::in(Payment::METHODS)],
            'reference' => ['nullable', 'string', 'max:100'],
        ]);
        abort_if($invoice->status === 'cancelled', 422, 'Note annulée.');
        if ($data['amount_cents'] > $invoice->dueCents()) {
            throw ValidationException::withMessages(['amount_cents' => __('Le montant dépasse le reste à payer (:due).', ['due' => mad($invoice->dueCents())])]);
        }
        $session = CashSession::current();
        if (! $session) {
            throw ValidationException::withMessages(['amount_cents' => __('Ouvrez la caisse avant d\'encaisser.')]);
        }

        DB::transaction(function () use ($invoice, $session, $data) {
            $this->recordPayment($invoice, $session, $data);
            $invoice->refreshStatus();
        });
        Audit::log('payment.create', $invoice, ['amount_cents' => $data['amount_cents'], 'method' => $data['method']]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Paiement enregistré.')]);

        return back();
    }

    /** RG-FA-01: an issued note is cancelled by a credit note, never deleted. */
    public function cancel(Request $request, Invoice $invoice)
    {
        abort_unless($this->current->can('billing.approve_discount') || $invoice->created_by === auth()->id(), 403);
        abort_if($invoice->status === 'cancelled', 422);
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']]);

        $paid = $invoice->paidCents();
        $session = CashSession::current();
        if ($paid > 0 && ! $session) {
            throw ValidationException::withMessages(['reason' => __('Ouvrez la caisse pour enregistrer le remboursement.')]);
        }

        DB::transaction(function () use ($invoice, $data, $paid, $session) {
            $remaining = $invoice->total_cents - $invoice->creditedCents();
            if ($remaining > 0) {
                CreditNote::create([
                    'invoice_id' => $invoice->id,
                    'number' => Sequence::nextFormatted($invoice->cabinet_id, 'credit_note', 'AV'),
                    'amount_cents' => $remaining,
                    'reason' => $data['reason'],
                    'created_by' => auth()->id(),
                ]);
            }
            if ($paid > 0) {
                // Refund traced as a regularization in the open session.
                Payment::create([
                    'invoice_id' => $invoice->id,
                    'cash_session_id' => $session->id,
                    'amount_cents' => -$paid,
                    'method' => $invoice->payments()->latest('paid_at')->value('method') ?? 'cash',
                    'is_regularization' => true,
                    'note' => __('Remboursement suite à annulation'),
                    'received_by' => auth()->id(),
                    'paid_at' => now(),
                ]);
            }
            $invoice->update(['status' => 'cancelled', 'claim_status' => $invoice->claim_status === 'to_send' ? null : $invoice->claim_status]);
            // Non-cancelled acts can be billed again.
            PerformedAct::query()->where('invoice_id', $invoice->id)->whereNull('cancelled_at')->update(['invoice_id' => null]);
        });
        Audit::log('invoice.cancel', $invoice, ['reason' => $data['reason'], 'refund_cents' => $paid]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Note annulée par un avoir.')]);

        return back();
    }

    /** AM-03: follow the organism's share of a tiers payant note (sent, paid or rejected). */
    public function claim(Request $request, Invoice $invoice)
    {
        abort_if($invoice->claim_status === null || $invoice->status === 'cancelled', 422);
        $data = $request->validate([
            'action' => ['required', Rule::in(['sent', 'paid', 'rejected'])],
            'reference' => ['nullable', 'string', 'max:100'],
            'date' => ['required', 'date'],
            'amount_cents' => ['nullable', 'integer', 'min:0'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $allowed = ['sent' => ['to_send'], 'paid' => ['to_send', 'sent'], 'rejected' => ['to_send', 'sent']];
        if (! in_array($invoice->claim_status, $allowed[$data['action']], true)) {
            throw ValidationException::withMessages(['action' => __('Cette étape n\'est pas possible pour cette note.')]);
        }

        if ($data['action'] === 'paid' && ($data['amount_cents'] ?? null) !== null && $data['amount_cents'] > $invoice->organism_share_cents) {
            throw ValidationException::withMessages(['amount_cents' => __('Le montant dépasse la part de l\'organisme.')]);
        }

        DB::transaction(function () use ($invoice, $data) {
            match ($data['action']) {
                'sent' => $invoice->update(['claim_status' => 'sent', 'claim_sent_on' => $data['date'], 'claim_reference' => $data['reference'] ?? $invoice->claim_reference]),
                'paid' => $invoice->update([
                    'claim_status' => 'paid', 'organism_paid_on' => $data['date'],
                    'organism_paid_cents' => $data['amount_cents'] ?? $invoice->organism_share_cents,
                    'claim_note' => $data['note'] ?? null,
                ]),
                // The organism refuses: the whole amount is owed by the patient again.
                'rejected' => $invoice->update(['claim_status' => 'rejected', 'organism_share_cents' => 0, 'claim_note' => $data['note'] ?? null]),
            };
            $invoice->refreshStatus();
        });
        Audit::log('invoice.claim_'.$data['action'], $invoice, ['amount_cents' => $data['amount_cents'] ?? null]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Suivi de la part organisme mis à jour.')]);

        return back();
    }

    public function openSession(Request $request)
    {
        $data = $request->validate(['opening_float_cents' => ['required', 'integer', 'min:0']]);
        abort_if(CashSession::current() !== null, 422, 'Une caisse est déjà ouverte.');
        $session = CashSession::create([
            'opened_by' => auth()->id(),
            'opened_at' => now(),
            'opening_float_cents' => $data['opening_float_cents'],
        ]);
        Audit::log('cash.open', $session, ['float_cents' => $data['opening_float_cents']]);

        return back();
    }

    /** FA-05, RG-FA-05: counted cash, difference with its reason. */
    public function closeSession(Request $request, CashSession $session)
    {
        abort_if($session->closed_at !== null, 422, 'Caisse déjà clôturée.');
        $data = $request->validate([
            'counted_cash_cents' => ['required', 'integer', 'min:0'],
            'difference_reason' => ['nullable', 'string', 'max:255'],
        ]);
        $expected = $session->expectedCashCents();
        $difference = $data['counted_cash_cents'] - $expected;
        if ($difference !== 0 && empty($data['difference_reason'])) {
            throw ValidationException::withMessages(['difference_reason' => __('Écart de :d : indiquez le motif.', ['d' => mad($difference)])]);
        }
        $session->update([
            'closed_by' => auth()->id(),
            'closed_at' => now(),
            'expected_cash_cents' => $expected,
            'counted_cash_cents' => $data['counted_cash_cents'],
            'difference_cents' => $difference,
            'difference_reason' => $difference !== 0 ? $data['difference_reason'] : null,
            'totals' => $session->totalsByMethod(),
        ]);
        Audit::log('cash.close', $session, ['difference_cents' => $difference]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Caisse clôturée.')]);
        Inertia::flash('print_url', route('cash-sessions.print', $session));

        return back();
    }

    public function printInvoice(Invoice $invoice)
    {
        abort_unless($this->invoiceScope()->whereKey($invoice->id)->exists(), 403);
        $invoice->load(['lines', 'payments', 'patient', 'doctor', 'creditNotes']);
        Audit::log('invoice.print', $invoice);

        return view('print.invoice', ['cabinet' => $this->current->cabinet(), 'invoice' => $invoice, 'locale' => app()->getLocale()]);
    }

    public function printSession(CashSession $session)
    {
        abort_unless($this->current->can('cash.read') || $this->current->can('cash.close'), 403);
        $session->load(['payments.invoice.patient', 'openedBy', 'closedBy']);

        return view('print.cash-session', ['cabinet' => $this->current->cabinet(), 'session' => $session, 'totals' => $session->totals ?? $session->totalsByMethod(), 'locale' => app()->getLocale()]);
    }

    private function recordPayment(Invoice $invoice, CashSession $session, array $p): Payment
    {
        return Payment::create([
            'invoice_id' => $invoice->id,
            'cash_session_id' => $session->id,
            'amount_cents' => $p['amount_cents'],
            'method' => $p['method'],
            'reference' => $p['reference'] ?? null,
            'received_by' => auth()->id(),
            'paid_at' => now(),
        ]);
    }

    /** A collaborating doctor only reads billing of their own acts (3.2). */
    private function invoiceScope()
    {
        $q = Invoice::query();
        if ($this->current->role() === Role::Collaborateur) {
            $q->where('doctor_id', auth()->id());
        }

        return $q;
    }

    private function serializeInvoice(Invoice $i): array
    {
        return [
            'id' => $i->id,
            'number' => $i->number,
            'issued_at' => $i->issued_at->toIso8601String(),
            'patient' => $i->relationLoaded('patient') ? $i->patient?->only(['id', 'full_name', 'file_number']) : null,
            'subtotal_cents' => $i->subtotal_cents,
            'discount_cents' => $i->discount_cents,
            'total_cents' => $i->total_cents,
            'paid_cents' => $i->paidCents(),
            'credited_cents' => $i->creditedCents(),
            'due_cents' => $i->dueCents(),
            'status' => $i->status,
            'organism_share_cents' => $i->organism_share_cents,
            'organism' => $i->relationLoaded('organism') ? $i->organism?->name : null,
            'organism_rate' => $i->organism_rate,
            'claim_status' => $i->claim_status,
            'claim_reference' => $i->claim_reference,
            'claim_sent_on' => $i->claim_sent_on?->toDateString(),
            'organism_paid_on' => $i->organism_paid_on?->toDateString(),
            'organism_paid_cents' => $i->organism_paid_cents,
        ];
    }

    private function serializeSession(CashSession $s): array
    {
        return [
            'id' => $s->id,
            'opened_at' => $s->opened_at->toIso8601String(),
            'closed_at' => $s->closed_at?->toIso8601String(),
            'opening_float_cents' => $s->opening_float_cents,
            'totals' => $s->closed_at ? $s->totals : $s->totalsByMethod(),
            'expected_cash_cents' => $s->closed_at ? $s->expected_cash_cents : $s->expectedCashCents(),
            'counted_cash_cents' => $s->counted_cash_cents,
            'difference_cents' => $s->difference_cents,
            'difference_reason' => $s->difference_reason,
        ];
    }
}
