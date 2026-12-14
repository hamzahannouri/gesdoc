<?php

namespace Database\Seeders;

use App\Models\Cabinet;
use App\Models\Membership;
use App\Models\User;
use App\Support\CurrentCabinet;
use Illuminate\Database\Seeder;

/**
 * Demo data (fictional). Accounts, all with the password "password":
 *   - dr.alami@gesdoc.test      médecin titulaire
 *   - dr.bennani@gesdoc.test    médecin collaborateur
 *   - accueil@gesdoc.test       assistante (mode hors ligne autorisé)
 *   - admin@gesdoc.test         administrateur (paramètres, pas de dossier médical)
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(ReferenceSeeder::class);

        $cabinet = Cabinet::create([
            'name' => 'Cabinet Dr Alami',
            'specialty' => 'Médecine générale',
            'address' => '12, rue des Orangers, Maârif',
            'city' => 'Casablanca',
            'phone' => '+212522000000',
            'email' => 'contact@cabinet-alami.test',
            'inpe' => '000000000',
            'ordre_number' => '0000',
            'timezone' => 'Africa/Casablanca',
            'locale' => 'fr',
            'settings' => [],
            'onboarded_at' => now(), // pilot cabinet: no plan, no limits (RG-COM-06)
        ]);

        $users = [
            ['Youssef Alami', 'dr.alami@gesdoc.test', 'titulaire', '#0f766e', ['title' => 'Dr', 'specialty' => 'Médecine générale', 'inpe' => '000000000', 'ordre_number' => '0000']],
            ['Salma Bennani', 'dr.bennani@gesdoc.test', 'collaborateur', '#7c3aed', ['title' => 'Dr', 'specialty' => 'Médecine générale']],
            ['Khadija Amrani', 'accueil@gesdoc.test', 'assistante', '#db2777', []],
            ['Admin Cabinet', 'admin@gesdoc.test', 'admin', '#475569', []],
        ];

        $members = [];
        foreach ($users as [$name, $email, $role, $color, $extra]) {
            $user = User::create(array_merge([
                'name' => $name,
                'email' => $email,
                'password' => 'password',
                'phone' => null,
                'locale' => 'fr',
                'is_active' => true,
                'current_cabinet_id' => $cabinet->id,
            ], $extra));
            $user->forceFill(['email_verified_at' => now()])->save();

            $members[$role] = Membership::create([
                'cabinet_id' => $cabinet->id,
                'user_id' => $user->id,
                'role' => $role,
                'is_active' => true,
                'offline_allowed' => in_array($role, ['titulaire', 'assistante'], true),
                'color' => $color,
            ]);
        }

        app(CurrentCabinet::class)->runAs($cabinet, function () use ($cabinet, $members) {
            (new DemoCabinetSeeder)->run($cabinet, $members);
        }, $members['titulaire']);
    }
}
