<?php

namespace App\Http\Controllers;

use App\Models\MedicalHistory;
use App\Models\Patient;
use App\Services\Audit;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** DP-03: medical history, allergies, current treatments. */
class MedicalHistoryController extends Controller
{
    public function store(Request $request, Patient $patient)
    {
        $item = $patient->history()->create([...$this->validated($request), 'created_by' => auth()->id()]);
        Audit::log('history.create', $item, ['type' => $item->type]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Antécédent ajouté.')]);

        return back();
    }

    public function update(Request $request, MedicalHistory $history)
    {
        $history->update($this->validated($request));
        Audit::log('history.update', $history);

        return back();
    }

    public function destroy(MedicalHistory $history)
    {
        // Kept for traceability: the item is deactivated rather than deleted.
        $history->update(['active' => false]);
        Audit::log('history.deactivate', $history);

        return back();
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'type' => ['required', Rule::in(MedicalHistory::TYPES)],
            'label' => ['required', 'string', 'max:255'],
            'icd10' => ['nullable', 'string', 'max:10'],
            'date' => ['nullable', 'date'],
            'note' => ['nullable', 'string', 'max:1000'],
            'active' => ['boolean'],
        ]);
    }
}
