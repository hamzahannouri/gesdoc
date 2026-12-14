<?php

return [
    // RG-UP-01 / EX-SEC-03: 2FA is mandatory for doctors and administrators.
    // Turned off in the demo .env so the seeded accounts can sign in at once.
    'enforce_2fa' => env('GESDOC_ENFORCE_2FA', true),

    // Optional Gotenberg (Chromium) endpoint for PDF rendering (section 7.2).
    // Empty = documents open as print-ready HTML pages (browser "Save as PDF").
    'gotenberg_url' => env('GOTENBERG_URL'),

    // CO-08 (lot 3): voice dictation of consultation notes. Off by default.
    //  - "browser": speech recognition built into the browser (Chrome, Edge, Safari). The browser
    //    maker processes the audio on its own servers, outside GesDoc's hosting.
    //  - "server": the audio goes to a transcription server you host (any endpoint compatible with
    //    POST /v1/audio/transcriptions, such as a Whisper server). Nothing is kept by GesDoc.
    'dictation' => [
        'driver' => env('GESDOC_DICTATION_DRIVER', 'off'),
        'url' => env('GESDOC_STT_URL'),
        'token' => env('GESDOC_STT_TOKEN'),
        'model' => env('GESDOC_STT_MODEL', 'whisper-1'),
        'timeout' => (int) env('GESDOC_STT_TIMEOUT', 60),
    ],

    // Section 4.9. Real SMS / WhatsApp providers are not wired yet: the "log" driver writes
    // each message to the application log instead of sending it.
    'reminders' => [
        'sms_driver' => env('GESDOC_SMS_DRIVER', 'log'),
        'whatsapp_driver' => env('GESDOC_WHATSAPP_DRIVER', 'log'),
        'send_from' => '08:00',          // RG-RA-03, Morocco time
        'send_until' => '20:00',
        'day_before_from' => '10:00',    // the day-before reminder leaves from this hour
    ],

    // RG-DO-02: optional ClamAV daemon (docker compose --profile antivirus).
    'clamav' => [
        'host' => env('GESDOC_CLAMAV_HOST'),
        'port' => env('GESDOC_CLAMAV_PORT', 3310),
    ],

    // Section 4.13 and chapter 8: the SaaS offer. Prices live in the plans table (console).
    'saas' => [
        'signup_enabled' => env('GESDOC_SIGNUP_ENABLED', false),
        'trial_plan' => 'pro',             // RG-COM-01
        'trial_days' => 14,
        'trial_sms' => 20,                 // a few SMS to try reminders; the plan's monthly SMS start once paid
        'read_only_days' => 30,            // RG-SP-01
        'export_days' => 90,               // RG-SP-02
        'renewal_notice_days' => 7,        // the renewal invoice is issued this many days before the end of the period
        'grace_days' => 15,                // unpaid renewal: read-only this many days after the end of the period
        'vat_rate' => 20,                  // TVA on GesDoc's own invoices, to confirm with the accountant
        'card_driver' => env('GESDOC_CARD_DRIVER'), // null: card payment off. 'fake' only for tests and demos.
        // Bank details printed for transfers. Placeholders until the company is registered.
        'transfer' => [
            'holder' => env('GESDOC_TRANSFER_HOLDER', 'GesDoc SARL (à compléter)'),
            'bank' => env('GESDOC_TRANSFER_BANK', 'À compléter'),
            'rib' => env('GESDOC_TRANSFER_RIB', 'À compléter'),
        ],
        'seller' => [
            'name' => env('GESDOC_SELLER_NAME', 'GesDoc'),
            'address' => env('GESDOC_SELLER_ADDRESS', 'À compléter'),
            'ice' => env('GESDOC_SELLER_ICE', 'À compléter'),
        ],
    ],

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
        'storage_quota_mb' => 2048,        // RG-DO-01, replaced by the plan's quota in lot 2 SaaS
        // 4.14 Patient portal. Off until the cabinet opens it in Paramètres > Portail patient.
        'portal_enabled' => false,         // PP-03 public page
        'portal_booking' => false,         // PP-01 and PP-02
        'portal_days_ahead' => 30,
        'portal_min_notice_hours' => 2,    // no online booking closer than this
        'portal_change_hours' => 24,       // moving or cancelling online stops this long before
        'portal_message' => null,          // short text on the public page
        'portal_map_url' => null,          // link to a map (Google Maps, OpenStreetMap)
        'portal_code_template' => [        // RG-PP-01
            'fr' => '{code} est votre code pour le {cabinet}. Il expire dans 10 minutes.',
            'ar' => '{code} هو رمزكم لدى {cabinet}. ينتهي بعد 10 دقائق.',
        ],
        'dictation_enabled' => false,      // CO-08, only if the platform has a dictation driver
        'reminders_enabled' => true,       // RA-01, only for patients who consented (RG-RA-01)
        'reminder_two_hours' => true,
        // RA-03. Variables: {patient} {date} {heure} {cabinet} {telephone} {lien}. No reason, no specialty (RG-RA-02).
        'reminder_templates' => [
            'day_before' => [
                'fr' => 'Bonjour {patient}, rappel de votre rendez-vous demain {date} à {heure} au {cabinet}. Confirmer ou annuler : {lien}',
                'ar' => 'مرحبا {patient}، نذكركم بموعدكم غدا {date} على الساعة {heure} في {cabinet}. للتأكيد أو الإلغاء: {lien}',
            ],
            'two_hours' => [
                'fr' => 'Bonjour {patient}, votre rendez-vous au {cabinet} est aujourd\'hui à {heure}. En cas d\'empêchement : {lien}',
                'ar' => 'مرحبا {patient}، موعدكم في {cabinet} اليوم على الساعة {heure}. في حالة تعذر الحضور: {lien}',
            ],
            'follow_up' => [
                'fr' => 'Bonjour {patient}, le {cabinet} vous rappelle qu\'il est temps de prendre rendez-vous. Appelez le {telephone}.',
                'ar' => 'مرحبا {patient}، يذكركم {cabinet} بأن الوقت قد حان لأخذ موعد. اتصلوا على {telephone}.',
            ],
        ],
    ],
];
