<?php

namespace App\Http\Controllers\Console;

use App\Http\Controllers\Controller;
use App\Models\InsuranceOrganism;
use App\Services\Audit;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** RG-AM-01: the platform super-administrator keeps the list of organisms, without code changes. */
class OrganismController extends Controller
{
    public function index()
    {
        return Inertia::render('console/organisms', [
            'organisms' => InsuranceOrganism::query()->orderBy('kind')->orderBy('name')->get(),
            'kinds' => InsuranceOrganism::KINDS,
        ]);
    }

    public function save(Request $request)
    {
        $data = $request->validate([
            'id' => ['nullable', 'integer', 'exists:insurance_organisms,id'],
            'code' => ['required', 'string', 'max:30', 'regex:/^[A-Z0-9_-]+$/', Rule::unique('insurance_organisms', 'code')->ignore($request->input('id'))],
            'name' => ['required', 'string', 'max:150'],
            'name_ar' => ['nullable', 'string', 'max:150'],
            'kind' => ['required', Rule::in(InsuranceOrganism::KINDS)],
            'form_name' => ['nullable', 'string', 'max:150'],
            'default_rate' => ['nullable', 'integer', 'min:0', 'max:100'],
            'active' => ['boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ], ['code.regex' => __('Code en majuscules, chiffres, tiret ou tiret bas.')]);

        $organism = ! empty($data['id']) ? InsuranceOrganism::query()->findOrFail($data['id']) : new InsuranceOrganism;
        $organism->fill(collect($data)->except('id')->all())->save();
        Audit::log('console.organism', $organism, ['code' => $organism->code, 'active' => $organism->active]);

        return back();
    }
}
