<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\URL;

/** DO-01 / DO-02: a PDF or an image added to the patient's file, stored encrypted. */
class PatientFile extends Model
{
    use BelongsToCabinet, SoftDeletes;

    public const CATEGORIES = ['biologie', 'imagerie', 'compte_rendu', 'courrier', 'autre'];

    public const MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif'];

    protected $guarded = ['id', 'cabinet_id'];

    protected $hidden = ['path', 'sha256'];

    protected function casts(): array
    {
        return ['document_date' => 'date'];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    /** RG-DO-02: the file is served only through a link valid a few minutes. */
    public function signedUrl(bool $download = false): string
    {
        return URL::temporarySignedRoute('patient-files.content', now()->addMinutes(5), ['file' => $this->id] + ($download ? ['telecharger' => 1] : []));
    }

    public function viewable(): bool
    {
        return in_array($this->mime, ['application/pdf', 'image/jpeg', 'image/png'], true);
    }
}
