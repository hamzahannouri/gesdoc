<?php

namespace App\Http\Controllers;

use App\Models\Expense;
use App\Models\Payment;
use App\Services\Audit;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** FA-07 cabinet expenses and FA-08 monthly export for the accountant. */
class ExpenseController extends Controller
{
    public const CATEGORIES = [
        'loyer' => 'Loyer',
        'salaires' => 'Salaires',
        'charges_sociales' => 'Charges sociales (CNSS)',
        'fournitures' => 'Fournitures et consommables',
        'equipement' => 'Équipement',
        'energie' => 'Eau et électricité',
        'telecom' => 'Téléphone et internet',
        'entretien' => 'Entretien et ménage',
        'honoraires' => 'Honoraires (comptable, avocat)',
        'impots' => 'Impôts et taxes',
        'logiciels' => 'Logiciels et abonnements',
        'autre' => 'Autre',
    ];

    public function __construct(private CurrentCabinet $current) {}

    public function index(Request $request)
    {
        [$month, $from, $to] = $this->month($request->query('mois'));
        $expenses = Expense::query()->whereBetween('spent_on', [$from->toDateString(), $to->toDateString()])
            ->orderByDesc('spent_on')->orderByDesc('id')->get();
        $receipts = $this->receipts($from, $to);

        return Inertia::render('expenses/index', [
            'month' => $month,
            'categories' => collect(self::CATEGORIES)->map(fn ($label, $value) => ['value' => $value, 'label' => $label])->values(),
            'expenses' => $expenses->map(fn (Expense $e) => [
                'id' => $e->id, 'spent_on' => $e->spent_on->toDateString(), 'category' => $e->category,
                'label' => $e->label, 'amount_cents' => $e->amount_cents,
            ]),
            'summary' => [
                'receipts_cents' => (int) $receipts->sum('amount_cents'),
                'receipts_by_method' => $receipts->groupBy('method')->map(fn ($g) => (int) $g->sum('amount_cents')),
                'expenses_cents' => (int) $expenses->sum('amount_cents'),
                'expenses_by_category' => $expenses->groupBy('category')->map(fn ($g) => (int) $g->sum('amount_cents')),
                'net_cents' => (int) $receipts->sum('amount_cents') - (int) $expenses->sum('amount_cents'),
            ],
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'spent_on' => ['required', 'date', 'before_or_equal:'.now()->addDay()->toDateString()],
            'category' => ['required', Rule::in(array_keys(self::CATEGORIES))],
            'label' => ['required', 'string', 'max:255'],
            'amount_cents' => ['required', 'integer', 'min:1', 'max:100000000'],
        ]);
        $expense = Expense::create($data + ['created_by' => auth()->id()]);
        Audit::log('expense.create', $expense, ['amount_cents' => $expense->amount_cents, 'category' => $expense->category]);

        return back();
    }

    public function destroy(Expense $expense)
    {
        Audit::log('expense.delete', $expense, $expense->only(['spent_on', 'category', 'label', 'amount_cents']));
        $expense->delete();

        return back();
    }

    /** FA-08: one CSV with the month's receipts and expenses, ready for Excel (UTF-8 BOM, semicolons). */
    public function export(Request $request): StreamedResponse
    {
        [$month, $from, $to] = $this->month($request->query('mois'));
        $tz = $this->current->cabinet()->timezone;
        $receipts = $this->receipts($from, $to);
        $expenses = Expense::query()->whereBetween('spent_on', [$from->toDateString(), $to->toDateString()])->orderBy('spent_on')->get();
        Audit::log('expense.export', null, ['month' => $month]);

        $methods = ['cash' => 'Espèces', 'card' => 'Carte', 'cheque' => 'Chèque', 'transfer' => 'Virement'];
        $amount = fn (int $cents) => number_format($cents / 100, 2, ',', '');

        return response()->streamDownload(function () use ($receipts, $expenses, $methods, $amount, $tz) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Type', 'Date', 'Pièce', 'Libellé', 'Catégorie ou mode', 'Montant (MAD)'], ';');
            foreach ($receipts as $p) {
                fputcsv($out, ['Recette', $p->paid_at->setTimezone($tz)->format('d/m/Y'), $p->invoice?->number,
                    $p->is_regularization ? 'Régularisation' : 'Encaissement', $methods[$p->method] ?? $p->method, $amount($p->amount_cents)], ';');
            }
            foreach ($expenses as $e) {
                fputcsv($out, ['Dépense', $e->spent_on->format('d/m/Y'), '', $e->label, self::CATEGORIES[$e->category] ?? $e->category, $amount(-$e->amount_cents)], ';');
            }
            fputcsv($out, [], ';');
            fputcsv($out, ['Total recettes', '', '', '', '', $amount((int) $receipts->sum('amount_cents'))], ';');
            fputcsv($out, ['Total dépenses', '', '', '', '', $amount(-(int) $expenses->sum('amount_cents'))], ';');
            fputcsv($out, ['Résultat', '', '', '', '', $amount((int) $receipts->sum('amount_cents') - (int) $expenses->sum('amount_cents'))], ';');
            fclose($out);
        }, "gesdoc-recettes-depenses-{$month}.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** @return array{0:string,1:CarbonImmutable,2:CarbonImmutable} month key, first and last local day */
    private function month(?string $value): array
    {
        $tz = $this->current->cabinet()->timezone;
        $start = $value && preg_match('/^\d{4}-\d{2}$/', $value)
            ? CarbonImmutable::createFromFormat('Y-m-d', $value.'-01', $tz)->startOfDay()
            : CarbonImmutable::now($tz)->startOfMonth();

        return [$start->format('Y-m'), $start, $start->endOfMonth()];
    }

    private function receipts(CarbonImmutable $from, CarbonImmutable $to)
    {
        return Payment::query()->with('invoice:id,number')
            ->whereBetween('paid_at', [$from->startOfDay()->utc(), $to->endOfDay()->utc()])
            ->orderBy('paid_at')->get();
    }
}
