<?php

namespace App\Http\Controllers;

use App\Models\LabResult;
use App\Models\LabTest;
use App\Models\Patient;
use App\Models\PatientLabTarget;
use App\Services\Audit;
use App\Support\CurrentCabinet;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** Section 4.10: lab results (DO-05), curves (DO-06), latest key values (DO-07), catalog (RG-DO-03). */
class LabController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    /** DO-05: several values from one report at once. */
    public function store(Request $request, Patient $patient)
    {
        $data = $request->validate([
            'sampled_on' => ['required', 'date', 'before_or_equal:today'],
            'patient_file_id' => ['nullable', 'integer'],
            'values' => ['required', 'array', 'min:1', 'max:30'],
            'values.*.lab_test_id' => ['required', 'integer'],
            'values.*.value' => ['required', 'numeric', 'min:0', 'max:100000'],
            'values.*.unit' => ['required', 'string', 'max:20'],
        ]);
        if (! empty($data['patient_file_id'])) {
            abort_unless($patient->files()->whereKey($data['patient_file_id'])->exists(), 422);
        }
        $tests = LabTest::query()->whereIn('id', collect($data['values'])->pluck('lab_test_id'))->get()->keyBy('id');

        DB::transaction(function () use ($data, $patient, $tests) {
            foreach ($data['values'] as $i => $row) {
                $test = $tests[$row['lab_test_id']] ?? throw ValidationException::withMessages(["values.{$i}.lab_test_id" => __('Analyse inconnue.')]);
                if (! in_array($row['unit'], $test->units(), true)) {
                    throw ValidationException::withMessages(["values.{$i}.unit" => __('Unité non prévue pour :t.', ['t' => $test->name])]);
                }
                $result = $patient->labResults()->create([
                    'lab_test_id' => $test->id,
                    'patient_file_id' => $data['patient_file_id'] ?? null,
                    'sampled_on' => $data['sampled_on'],
                    'value' => $row['value'],
                    'unit' => $row['unit'],
                    'value_ref' => $test->toReference((float) $row['value'], $row['unit']),
                    'entered_by' => auth()->id(),
                ]);
                Audit::log('lab.create', $result, ['test' => $test->code]);
            }
        });
        Inertia::flash('toast', ['type' => 'success', 'message' => __(':n résultat(s) enregistré(s).', ['n' => count($data['values'])])]);

        return back();
    }

    /** RG-DO-04: a correction keeps the previous value. */
    public function update(Request $request, LabResult $result)
    {
        $data = $request->validate([
            'value' => ['required', 'numeric', 'min:0', 'max:100000'],
            'unit' => ['required', 'string', 'max:20'],
            'sampled_on' => ['required', 'date', 'before_or_equal:today'],
            'reason' => ['required', 'string', 'max:255'],
        ]);
        $test = $result->test;
        if (! in_array($data['unit'], $test->units(), true)) {
            throw ValidationException::withMessages(['unit' => __('Unité non prévue pour :t.', ['t' => $test->name])]);
        }
        $history = $result->history ?? [];
        $history[] = [
            'value' => $result->value, 'unit' => $result->unit, 'sampled_on' => $result->sampled_on->toDateString(),
            'by' => auth()->user()->name, 'at' => now()->toIso8601String(), 'reason' => $data['reason'],
        ];
        $result->update([
            'value' => $data['value'], 'unit' => $data['unit'], 'sampled_on' => $data['sampled_on'],
            'value_ref' => $test->toReference((float) $data['value'], $data['unit']), 'history' => $history,
        ]);
        Audit::log('lab.correct', $result, ['reason' => $data['reason']]);

        return back();
    }

    /** DO-06: the doctor's objective for this patient. */
    public function saveTarget(Request $request, Patient $patient)
    {
        $data = $request->validate([
            'lab_test_id' => ['required', 'integer'],
            'low' => ['nullable', 'numeric'],
            'high' => ['nullable', 'numeric', 'gte:low'],
        ]);
        $test = LabTest::query()->findOrFail($data['lab_test_id']);
        if ($data['low'] === null && $data['high'] === null) {
            PatientLabTarget::query()->where('patient_id', $patient->id)->where('lab_test_id', $test->id)->delete();
        } else {
            PatientLabTarget::query()->updateOrCreate(
                ['patient_id' => $patient->id, 'lab_test_id' => $test->id],
                ['low' => $data['low'], 'high' => $data['high'], 'set_by' => auth()->id()],
            );
        }
        Audit::log('lab.target', $patient, ['test' => $test->code]);

        return back();
    }

    /** Data for the patient's "Résultats" tab and the latest key values. */
    public static function patientData(Patient $patient): array
    {
        $tests = LabTest::query()->where('active', true)->orderBy('position')->orderBy('name')->get();
        $results = $patient->labResults()->with('enteredBy:id,name')->orderBy('sampled_on')->get();
        $targets = PatientLabTarget::query()->where('patient_id', $patient->id)->get()->keyBy('lab_test_id');
        $files = $patient->files()->get(['id', 'title'])->keyBy('id');

        return [
            'labTests' => $tests->map(fn (LabTest $t) => [
                'id' => $t->id, 'code' => $t->code, 'name' => $t->name, 'name_ar' => $t->name_ar, 'unit' => $t->unit,
                'units' => $t->units(), 'decimals' => $t->decimals, 'key' => $t->key, 'own' => $t->cabinet_id !== null,
                'range' => $t->rangeFor($patient->sex, $patient->age),
                'target' => ($g = $targets->get($t->id)) ? ['low' => $g->low, 'high' => $g->high] : null,
            ])->values(),
            'labResults' => $results->map(fn (LabResult $r) => [
                'id' => $r->id, 'lab_test_id' => $r->lab_test_id, 'sampled_on' => $r->sampled_on->toDateString(),
                'value' => $r->value, 'unit' => $r->unit, 'value_ref' => $r->value_ref,
                'file' => $r->patient_file_id && $files->has($r->patient_file_id) ? ['id' => $r->patient_file_id, 'title' => $files[$r->patient_file_id]->title] : null,
                'entered_by' => $r->enteredBy?->name, 'entered_at' => $r->created_at->toIso8601String(),
                'history' => $r->history ?? [],
            ])->values(),
        ];
    }

    /** DO-07: last value of each key test, with its flag against normal values. @return Collection<int, array> */
    public static function latestKey(Patient $patient): Collection
    {
        $tests = LabTest::query()->where('active', true)->where('key', true)->orderBy('position')->get()->keyBy('id');
        if ($tests->isEmpty()) {
            return collect();
        }

        return $patient->labResults()->whereIn('lab_test_id', $tests->keys())
            ->orderByDesc('sampled_on')->orderByDesc('id')->get()
            ->unique('lab_test_id')
            ->sortBy(fn (LabResult $r) => $tests[$r->lab_test_id]->position)
            ->map(function (LabResult $r) use ($tests, $patient) {
                $test = $tests[$r->lab_test_id];
                $range = $test->rangeFor($patient->sex, $patient->age);

                return [
                    'code' => $test->code, 'name' => $test->name, 'value' => $r->value, 'unit' => $r->unit,
                    'sampled_on' => $r->sampled_on->toDateString(),
                    'flag' => self::flag($r->value_ref, $range),
                ];
            })->values();
    }

    public static function flag(float $value, ?array $range): ?string
    {
        if (! $range) {
            return null;
        }
        if ($range['low'] !== null && $value < $range['low']) {
            return 'low';
        }
        if ($range['high'] !== null && $value > $range['high']) {
            return 'high';
        }

        return null;
    }

    /** RG-DO-04: the doctor adds tests to the cabinet's own catalog. */
    public function saveTest(Request $request)
    {
        $cabinetId = $this->current->id();
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'code' => ['required', 'string', 'max:20', 'regex:/^[A-Z0-9_]+$/'],
            'name' => ['required', 'string', 'max:150'],
            'name_ar' => ['nullable', 'string', 'max:150'],
            'unit' => ['required', 'string', 'max:20'],
            'decimals' => ['required', 'integer', 'between:0,4'],
            'low' => ['nullable', 'numeric'],
            'high' => ['nullable', 'numeric'],
            'key' => ['boolean'],
            'active' => ['boolean'],
        ], ['code.regex' => __('Code en majuscules, chiffres ou tiret bas.')]);

        $test = ! empty($data['id']) ? LabTest::query()->whereKey($data['id'])->where('cabinet_id', $cabinetId)->firstOrFail() : new LabTest;
        $taken = LabTest::query()->where('code', $data['code'])->when($test->exists, fn ($q) => $q->whereKeyNot($test->id))->exists();
        if ($taken) {
            throw ValidationException::withMessages(['code' => __('Ce code existe déjà.')]);
        }
        $test->forceFill([
            'cabinet_id' => $cabinetId,
            'code' => $data['code'], 'name' => $data['name'], 'name_ar' => $data['name_ar'] ?? null, 'unit' => $data['unit'],
            'decimals' => $data['decimals'], 'key' => $data['key'] ?? false, 'active' => $data['active'] ?? true,
            'ranges' => ($data['low'] ?? null) !== null || ($data['high'] ?? null) !== null ? [['sex' => null, 'low' => $data['low'] ?? null, 'high' => $data['high'] ?? null]] : null,
            'position' => $test->position ?? 500,
        ])->save();
        Audit::log('lab.test', $test, ['code' => $test->code]);

        return back();
    }

    public static function settingsProps(): array
    {
        return ['labTests' => LabTest::query()->orderByRaw('cabinet_id is not null')->orderBy('position')->orderBy('name')->get()
            ->map(fn (LabTest $t) => $t->only(['id', 'code', 'name', 'name_ar', 'unit', 'decimals', 'key', 'active', 'ranges', 'alt_units']) + ['own' => $t->cabinet_id !== null])];
    }
}
