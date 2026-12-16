<?php

namespace App\Http\Controllers;

use App\Models\Consultation;
use App\Models\DocumentTemplate;
use App\Models\MedicalDocument;
use App\Services\Audit;
use App\Services\Sequence;
use App\Support\CurrentCabinet;
use App\Support\Verification;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** 4.6 Certificates and letters (CE-01..CE-03). */
class DocumentController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    public function store(Request $request, Consultation $consultation)
    {
        abort_unless($consultation->doctor_id === auth()->id(), 403);
        $data = $request->validate([
            'document_template_id' => ['required', 'integer'],
            'rest_starts_on' => ['nullable', 'date'],
            'rest_days' => ['nullable', 'integer', 'between:1,365'],
            'recipient' => ['nullable', 'string', 'max:255'],
            'summary' => ['nullable', 'string', 'max:10000'],
            'text' => ['nullable', 'string', 'max:10000'],
        ]);
        $template = DocumentTemplate::query()->where('active', true)->findOrFail($data['document_template_id']);

        // RG-CE-03: a rest certificate states its start date and its length in days.
        if ($template->requires_rest_days && (empty($data['rest_starts_on']) || empty($data['rest_days']))) {
            throw ValidationException::withMessages(['rest_days' => __('Indiquez la date de début et la durée du repos en jours.')]);
        }

        $patient = $consultation->patient;
        $doctor = $consultation->doctor;
        $cabinet = $this->current->cabinet();
        $locale = $template->language;
        $dateFmt = fn ($d) => $d ? CarbonImmutable::parse($d)->format('d/m/Y') : '';
        $restStart = $data['rest_starts_on'] ?? null;
        $restEnd = $restStart && ! empty($data['rest_days'])
            ? CarbonImmutable::parse($restStart)->addDays((int) $data['rest_days'] - 1)->toDateString()
            : null;

        $vars = [
            'patient.nom' => mb_strtoupper($patient->last_name),
            'patient.prenom' => $patient->first_name,
            'patient.nom_complet' => $patient->full_name,
            'patient.date_naissance' => $dateFmt($patient->birth_date),
            'patient.age' => (string) ($patient->age ?? ''),
            'patient.cin' => (string) $patient->cin,
            'medecin.nom' => $doctor->displayName(),
            'medecin.specialite' => (string) ($doctor->specialty ?? $cabinet->specialty),
            'cabinet.nom' => $cabinet->name,
            'cabinet.ville' => (string) $cabinet->city,
            'date' => now($cabinet->timezone)->format('d/m/Y'),
            'repos.debut' => $dateFmt($restStart),
            'repos.jours' => (string) ($data['rest_days'] ?? ''),
            'repos.fin' => $dateFmt($restEnd),
            'destinataire' => (string) ($data['recipient'] ?? ''),
            'resume' => (string) ($data['summary'] ?? ''),
            'texte' => (string) ($data['text'] ?? ''),
        ];
        $body = preg_replace_callback('/\{\{\s*([a-z_.]+)\s*\}\}/', fn ($m) => $vars[$m[1]] ?? $m[0], $template->body);

        $document = DB::transaction(fn () => MedicalDocument::create([
            'patient_id' => $patient->id,
            'doctor_id' => $doctor->id,
            'consultation_id' => $consultation->id,
            'document_template_id' => $template->id,
            'type' => $template->type,
            'number' => Sequence::nextFormatted($cabinet->id, 'document', 'DOC'),
            'title' => $template->name,
            'language' => $locale,
            'body' => $body,
            'rest_starts_on' => $restStart,
            'rest_days' => $data['rest_days'] ?? null,
            'recipient' => $data['recipient'] ?? null,
            'issued_at' => now(),
            'verify_token' => Verification::token(),
        ]));
        Audit::log('document.issue', $document, ['number' => $document->number, 'type' => $document->type]);

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['document' => $document->only(['id', 'number', 'title']), 'print_url' => route('documents.print', $document)]);
        }
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Document :n créé.', ['n' => $document->number])]);

        return back();
    }

    public function print(MedicalDocument $document)
    {
        Audit::log('document.print', $document);

        return view('print.document', [
            'cabinet' => $this->current->cabinet(),
            'document' => $document,
            'patient' => $document->patient,
            'doctor' => $document->doctor,
            'locale' => $document->language,
        ]);
    }
}
