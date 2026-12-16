<?php

/*
 * SaaS catalogue: modules, métiers and default plans.
 *
 * A cabinet's modules = core modules + modules of its plan + modules of its métier
 * + extra modules switched on by the platform admin.
 * Modules marked 'available' => false are announced but not built yet.
 */
return [
    // Always on, whatever the plan.
    'core_modules' => ['agenda', 'patients', 'consultations', 'ordonnances', 'facturation'],

    'modules' => [
        'agenda' => ['label' => 'Agenda et salle d\'attente', 'available' => true],
        'patients' => ['label' => 'Dossiers patients', 'available' => true],
        'consultations' => ['label' => 'Consultations', 'available' => true],
        'ordonnances' => ['label' => 'Ordonnances et examens', 'available' => true],
        'facturation' => ['label' => 'Notes d\'honoraires et caisse', 'available' => true],
        'certificats' => ['label' => 'Certificats et lettres', 'available' => true],
        'depenses' => ['label' => 'Dépenses et résultat du mois', 'available' => true],
        'hors_ligne' => ['label' => 'Mode hors ligne', 'available' => true],
        'amo' => ['label' => 'AMO : tiers payant, feuilles de soins, accords préalables', 'available' => true],
        'rappels_sms' => ['label' => 'Rappels par SMS et WhatsApp', 'available' => true],
        'stats_avancees' => ['label' => 'Statistiques détaillées', 'available' => true],
        'schema_dentaire' => ['label' => 'Schéma dentaire et plan de traitement', 'available' => false],
        'croissance' => ['label' => 'Courbes de croissance', 'available' => false],
        'grossesse' => ['label' => 'Suivi de grossesse', 'available' => false],
        'seances' => ['label' => 'Séances de rééducation', 'available' => false],
        'photos' => ['label' => 'Photos cliniques', 'available' => false],
    ],

    // Métier chosen when the cabinet is created: label printed on documents and default modules.
    'metiers' => [
        'generaliste' => ['label' => 'Médecine générale', 'modules' => ['certificats']],
        'dentiste' => ['label' => 'Chirurgien-dentiste', 'modules' => ['certificats', 'schema_dentaire']],
        'pediatre' => ['label' => 'Pédiatrie', 'modules' => ['certificats', 'croissance']],
        'gynecologue' => ['label' => 'Gynécologie-obstétrique', 'modules' => ['certificats', 'grossesse']],
        'dermatologue' => ['label' => 'Dermatologie', 'modules' => ['certificats', 'photos']],
        'kinesitherapeute' => ['label' => 'Kinésithérapie', 'modules' => ['seances']],
        'cardiologue' => ['label' => 'Cardiologie', 'modules' => ['certificats']],
        'ophtalmologue' => ['label' => 'Ophtalmologie', 'modules' => ['certificats']],
        'autre' => ['label' => 'Autre spécialité', 'modules' => ['certificats']],
    ],

    // Default plans created by the migration. Prices in centimes of dirham, to adjust in /plateforme/plans.
    'default_plans' => [
        ['code' => 'essentiel', 'name' => 'Essentiel', 'price_monthly_cents' => 30000, 'price_yearly_cents' => 300000, 'max_users' => 2, 'storage_limit_mb' => 2048, 'modules' => []],
        ['code' => 'cabinet', 'name' => 'Cabinet', 'price_monthly_cents' => 50000, 'price_yearly_cents' => 500000, 'max_users' => 5, 'storage_limit_mb' => 10240, 'modules' => ['depenses', 'hors_ligne', 'amo', 'rappels_sms', 'stats_avancees']],
        ['code' => 'clinique', 'name' => 'Clinique', 'price_monthly_cents' => 120000, 'price_yearly_cents' => 1200000, 'max_users' => null, 'storage_limit_mb' => 51200, 'modules' => ['depenses', 'hors_ligne', 'amo', 'rappels_sms', 'stats_avancees']],
    ],

    // Days of full access after the end of a paid period, before the cabinet becomes read-only.
    'grace_days' => (int) env('GESDOC_GRACE_DAYS', 7),
    'trial_days' => (int) env('GESDOC_TRIAL_DAYS', 14),
];
