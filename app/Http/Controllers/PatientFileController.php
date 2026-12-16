<?php

namespace App\Http\Controllers;

use App\Models\Patient;
use App\Models\PatientFile;
use App\Services\Audit;
use App\Services\FileScanner;
use App\Services\VirusFoundException;
use App\Support\CurrentCabinet;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use RuntimeException;

/** Section 4.10: documents and images added to the patient's file (DO-01 to DO-03). */
class PatientFileController extends Controller
{
    public function __construct(private CurrentCabinet $current) {}

    public function store(Request $request, Patient $patient, FileScanner $scanner)
    {
        $data = $request->validate([
            // RG-DO-01: PDF, JPEG, PNG, HEIC, 20 MB at most.
            'file' => ['required', 'file', 'max:20480', 'mimetypes:'.implode(',', PatientFile::MIMES)],
            'category' => ['required', Rule::in(PatientFile::CATEGORIES)],
            'title' => ['nullable', 'string', 'max:150'],
            'document_date' => ['required', 'date', 'before_or_equal:today'],
            'consultation_id' => ['nullable', 'integer'],
        ]);
        $upload = $request->file('file');
        $contents = (string) file_get_contents($upload->getRealPath());

        $cabinet = $this->current->cabinet();
        $used = (int) PatientFile::query()->sum('size');
        $quota = $cabinet->limit('storage_mb');
        if ($quota !== null && $used + strlen($contents) > $quota * 1024 * 1024) {
            throw ValidationException::withMessages(['file' => __('L’espace de stockage du cabinet est plein.')]);
        }

        try {
            $scan = $scanner->scan($contents);
        } catch (VirusFoundException $e) {
            Audit::log('file.virus', $patient, ['name' => $upload->getClientOriginalName()]);
            throw ValidationException::withMessages(['file' => $e->getMessage()]);
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages(['file' => $e->getMessage()]);
        }

        if (! empty($data['consultation_id'])) {
            abort_unless($patient->consultations()->whereKey($data['consultation_id'])->exists(), 422);
        }

        // RG-DO-02: stored encrypted with the application key, outside the public folder.
        $path = "cabinets/{$cabinet->id}/patients/{$patient->id}/".Str::uuid().'.bin';
        Storage::disk('local')->put($path, Crypt::encryptString($contents));

        $file = $patient->files()->create([
            'consultation_id' => $data['consultation_id'] ?? null,
            'category' => $data['category'],
            'title' => ($data['title'] ?? null) ?: pathinfo($upload->getClientOriginalName(), PATHINFO_FILENAME),
            'document_date' => $data['document_date'],
            'original_name' => mb_substr($upload->getClientOriginalName(), 0, 255),
            'mime' => $upload->getMimeType(),
            'size' => strlen($contents),
            'path' => $path,
            'sha256' => hash('sha256', $contents),
            'scan_status' => $scan,
            'uploaded_by' => auth()->id(),
        ]);
        Audit::log('file.upload', $file, ['category' => $file->category, 'size' => $file->size]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Document ajouté au dossier.')]);

        return back();
    }

    /** A fresh signed link, asked by the viewer when it opens. */
    public function link(PatientFile $file)
    {
        return response()->json(['url' => $file->signedUrl(), 'download' => $file->signedUrl(true), 'viewable' => $file->viewable(), 'mime' => $file->mime]);
    }

    /** RG-DO-02: served only through a signed link valid 5 minutes, to a signed-in member of the cabinet. */
    public function content(Request $request, PatientFile $file)
    {
        $contents = Crypt::decryptString(Storage::disk('local')->get($file->path));
        abort_unless(hash('sha256', $contents) === $file->sha256, 500, 'Fichier altéré.');
        Audit::log('file.view', $file);

        $name = Str::slug($file->title).'.'.(pathinfo($file->original_name, PATHINFO_EXTENSION) ?: 'bin');

        return response($contents, 200, [
            'Content-Type' => $file->mime,
            'Content-Disposition' => ($request->boolean('telecharger') ? 'attachment' : 'inline').'; filename="'.$name.'"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'",
        ]);
    }

    public function update(Request $request, PatientFile $file)
    {
        $data = $request->validate([
            'category' => ['required', Rule::in(PatientFile::CATEGORIES)],
            'title' => ['required', 'string', 'max:150'],
            'document_date' => ['required', 'date', 'before_or_equal:today'],
        ]);
        $file->update($data);
        Audit::log('file.update', $file, $data);

        return back();
    }

    /** The file stays recoverable (soft delete); only a doctor can do it. */
    public function destroy(PatientFile $file)
    {
        $file->delete();
        Audit::log('file.delete', $file);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Document retiré du dossier.')]);

        return back();
    }
}
