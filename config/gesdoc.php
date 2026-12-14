<?php

return [
    // RG-UP-01 / EX-SEC-03: 2FA is mandatory for doctors and administrators.
    // Turned off in the demo .env so the seeded accounts can sign in at once.
    'enforce_2fa' => env('GESDOC_ENFORCE_2FA', true),

    // Optional Gotenberg (Chromium) endpoint for PDF rendering (section 7.2).
    // Empty = documents open as print-ready HTML pages (browser "Save as PDF").
    'gotenberg_url' => env('GOTENBERG_URL'),

    'default_settings' => [
        'no_show_threshold' => 3,          // RG-AG-04
        'no_show_window_months' => 12,
        'session_timeout_minutes' => 30,   // RG-UP-02 (15..60)
        'consultation_edit_hours' => 24,   // RG-CO-02
        'collaborators_see_all_patients' => true,
        'assistant_discount_cap_cents' => 5000, // RG-FA-02
        'vat_mode' => 'exempt',            // RG-FA-04, set with the accountant
        'retention_years' => 20,           // EX-REG-06, to confirm
        'opening_time' => '08:00',
        'closing_time' => '19:00',
        'vitals_thresholds' => [           // RG-CO-01
            'bp_systolic' => [90, 140],
            'bp_diastolic' => [60, 90],
            'pulse' => [50, 100],
            'temperature' => [36.0, 37.8],
            'spo2' => [94, 100],
            'glycemia' => [0.7, 1.26],
            'bmi' => [18.5, 25],
        ],
        'vaccine_booster_days' => 365,     // default proposal for RG-CO-06
    ],
];
