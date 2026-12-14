<?php

namespace App\Enums;

/**
 * Roles of a member inside a cabinet (section 3).
 * Abilities follow the rights matrix 3.2; the titulaire can refine them per user.
 */
enum Role: string
{
    case Titulaire = 'titulaire';
    case Collaborateur = 'collaborateur';
    case Assistante = 'assistante';
    case Admin = 'admin';

    public function label(): string
    {
        return match ($this) {
            self::Titulaire => 'Médecin titulaire',
            self::Collaborateur => 'Médecin collaborateur',
            self::Assistante => 'Assistante médicale',
            self::Admin => 'Administrateur du cabinet',
        };
    }

    public function isDoctor(): bool
    {
        return $this === self::Titulaire || $this === self::Collaborateur;
    }

    /** @return list<string> */
    public function abilities(): array
    {
        return match ($this) {
            self::Titulaire => [
                'agenda.read', 'agenda.write', 'patients.read', 'patients.write',
                'clinical.read', 'clinical.write', 'prescriptions.write', 'prescriptions.print',
                'documents.upload', 'billing.read', 'billing.write', 'billing.approve_discount',
                'cash.close', 'stats.read', 'users.manage', 'settings.read', 'settings.write',
                'audit.read', 'patients.merge', 'data.export', 'consult.perform', 'expenses.manage', 'amo.manage', 'stock.manage',
            ],
            self::Collaborateur => [
                'agenda.read', 'agenda.write', 'patients.read', 'patients.write',
                'clinical.read', 'clinical.write', 'prescriptions.write', 'prescriptions.print',
                'documents.upload', 'billing.read_own', 'stats.read_own', 'settings.read', 'consult.perform', 'amo.manage', 'stock.manage',
            ],
            self::Assistante => [
                'agenda.read', 'agenda.write', 'patients.read', 'patients.write',
                'prescriptions.print', 'documents.upload', 'billing.read', 'billing.write',
                'cash.close', 'settings.read', 'amo.manage', 'stock.manage',
            ],
            self::Admin => [
                'agenda.read', 'patients.read', 'billing.read', 'cash.read', 'stats.read',
                'users.manage', 'settings.read', 'settings.write', 'audit.read', 'data.export', 'expenses.manage',
            ],
        };
    }

    /** @return list<array{value:string,label:string}> */
    public static function options(): array
    {
        return array_map(fn (self $r) => ['value' => $r->value, 'label' => $r->label()], self::cases());
    }
}
