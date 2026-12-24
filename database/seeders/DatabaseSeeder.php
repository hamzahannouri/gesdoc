<?php

namespace Database\Seeders;

use App\Models\Cabinet;
use App\Models\Membership;
use App\Models\Plan;
use App\Models\User;
use App\Services\UsageMeter;
use App\Support\CurrentCabinet;
use App\Support\DemoAccounts;
use Illuminate\Database\Seeder;

/**
 * Demo data (fictional). Accounts (password: see App\Support\DemoAccounts):
 *   - dr.alami@gesdoc.test      médecin titulaire
 *   - dr.bennani@gesdoc.test    médecin collaborateur
 *   - accueil@gesdoc.test       assistante (mode hors ligne autorisé)
 *   - admin@gesdoc.test         administrateur (paramètres, pas de dossier médical)
 *   - plateforme@gesdoc.test    administrateur de la plateforme (abonnements, aucune donnée patient)
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(ReferenceSeeder::class);

        $cabinet = Cabinet::create([
            'name' => 'Cabinet Dr Alami',
            'specialty' => 'Médecine générale',
            'metier' => 'generaliste',
            'address' => '12, rue des Orangers, Maârif',
            'city' => 'Casablanca',
            'phone' => '+212522000000',
            'email' => 'contact@cabinet-alami.test',
            'inpe' => '000000000',
            'ordre_number' => '0000',
            'timezone' => 'Africa/Casablanca',
            'locale' => 'fr',
            'settings' => [],
        ]);

        $users = [
            ['Hamza Hannouri', 'dr.alami@gesdoc.test', 'titulaire', '#0f766e', ['title' => 'Dr', 'specialty' => 'Médecine générale', 'inpe' => '000000000', 'ordre_number' => '0000']],
            ['Salma Bennani', 'dr.bennani@gesdoc.test', 'collaborateur', '#7c3aed', ['title' => 'Dr', 'specialty' => 'Médecine générale']],
            ['Fatimazahra', 'accueil@gesdoc.test', 'assistante', '#db2777', []],
            ['Admin Cabinet', 'admin@gesdoc.test', 'admin', '#475569', []],
        ];

        $members = [];
        foreach ($users as [$name, $email, $role, $color, $extra]) {
            $user = User::create(array_merge([
                'name' => $name,
                'email' => $email,
                'password' => app(DemoAccounts::class)->password(),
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

        // Demo subscription: "Cabinet" plan, monthly, paid until the end of next month.
        $cabinet->subscription()->create([
            'plan_id' => Plan::query()->where('code', 'cabinet')->value('id'),
            'billing_cycle' => 'monthly',
            'status' => 'active',
            'started_on' => now()->subMonths(2)->toDateString(),
            'current_period_end' => now()->addMonth()->endOfMonth()->toDateString(),
        ]);

        // Platform admin (demo only): sees cabinets and subscriptions, never patient data.
        $this->call(PlatformAdminSeeder::class);

        app(UsageMeter::class)->measureAll();
        $this->call(DemoHistorySeeder::class);

        $demo = app(DemoAccounts::class);
        if ($demo->generated()) {
            $this->command?->warn('Mot de passe des comptes de démonstration (affiché une seule fois) : '.$demo->password());
        }
    }
}
