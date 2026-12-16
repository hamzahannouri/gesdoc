<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCabinet;
use Illuminate\Database\Eloquent\Model;

class DocumentTemplate extends Model
{
    use BelongsToCabinet;

    protected $guarded = ['id', 'cabinet_id'];

    public const TYPES = ['certificat', 'lettre', 'compte_rendu'];

    /** Variables available in templates (CE-03). */
    public const VARIABLES = [
        'patient.nom', 'patient.prenom', 'patient.nom_complet', 'patient.date_naissance', 'patient.age', 'patient.cin',
        'medecin.nom', 'medecin.specialite', 'cabinet.nom', 'cabinet.ville', 'date',
        'repos.debut', 'repos.jours', 'repos.fin', 'destinataire', 'resume', 'texte',
    ];

    protected function casts(): array
    {
        return ['active' => 'boolean', 'requires_rest_days' => 'boolean'];
    }
}
