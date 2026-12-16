export type Role = 'titulaire' | 'collaborateur' | 'assistante' | 'admin';

export type CabinetRef = {
    id: number;
    name: string;
    timezone: string;
    metier?: string;
    modules?: string[];
    dictation?: 'browser' | 'server' | null;
};

/** Branding of a cabinet's own sign-in page (/c/{slug}). */
export type CabinetBrand = {
    name: string;
    slug: string | null;
    logo_url: string | null;
    background_url: string | null;
    color: string | null;
};

export type SubscriptionBanner = {
    access: 'full' | 'grace' | 'read_only' | 'suspended';
    status: string;
    period_end: string;
    grace_ends_on: string;
    plan: string | null;
    billing_cycle: 'monthly' | 'yearly' | null;
    users: { used: number; max: number | null } | null;
};

export type PatientSummary = {
    id: number;
    file_number: string;
    full_name: string;
    last_name: string;
    first_name: string;
    full_name_ar: string | null;
    sex: 'M' | 'F';
    birth_date: string | null;
    age: number | null;
    phone: string | null;
    cin: string | null;
    coverage_type: string;
    archived: boolean;
    no_show_count?: number;
};

export type Doctor = { id: number; name: string; color: string | null };

export type AppointmentType = {
    id: number;
    name: string;
    duration_minutes: number;
    color: string;
};

export type AppointmentEvent = {
    id: number;
    starts_at: string;
    ends_at: string;
    status: string;
    doctor_id: number;
    doctor: string | null;
    patient: {
        id: number;
        full_name: string;
        file_number: string;
        phone: string | null;
    } | null;
    type: { id: number; name: string; color: string } | null;
    reason: string | null;
    notes: string | null;
    source: string;
    forced_overbooking: boolean;
    is_urgent: boolean;
    no_show_count?: number;
    allowed_transitions: string[];
    queue_state?: string | null;
    arrived_at?: string | null;
    called_at?: string | null;
    consultation_id?: number | null;
};

export type Paginated<T> = {
    data: T[];
    links: { url: string | null; label: string; active: boolean }[];
    current_page: number;
    last_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

export type PrescriptionLine = {
    id?: number;
    medication_id?: number | null;
    exam_id?: number | null;
    label: string;
    dose?: string | null;
    frequency?: string | null;
    moment?: string | null;
    duration?: string | null;
    route?: string | null;
    instructions?: string | null;
    posology?: string;
};

export type Prescription = {
    id: number;
    number: string | null;
    type: 'medicaments' | 'biologie' | 'imagerie';
    language: 'fr' | 'ar';
    status: 'draft' | 'issued' | 'cancelled';
    notes: string | null;
    consultation_id: number | null;
    replaces_id: number | null;
    issued_at: string | null;
    lines: PrescriptionLine[];
    allergy_warnings: { line: string; allergy: string }[];
};

export type PerformedAct = {
    id: number;
    code: string;
    label: string;
    kind: string;
    quantity: number;
    unit_price_cents: number;
    total_cents: number;
    details: Record<string, string> | null;
    next_booster_on: string | null;
    billed: boolean;
    cancelled_at: string | null;
    cancel_reason: string | null;
    doctor?: string | null;
    performed_at?: string;
};

export type InvoiceSummary = {
    id: number;
    number: string;
    issued_at: string;
    patient: { id: number; full_name: string; file_number: string } | null;
    subtotal_cents: number;
    discount_cents: number;
    total_cents: number;
    paid_cents: number;
    credited_cents: number;
    due_cents: number;
    status: string;
    organism_share_cents?: number;
    organism?: string | null;
    organism_rate?: number | null;
    claim_status?: string | null;
    claim_reference?: string | null;
    claim_sent_on?: string | null;
    organism_paid_on?: string | null;
    organism_paid_cents?: number | null;
};

export type CashSessionInfo = {
    id: number;
    opened_at: string;
    closed_at: string | null;
    opening_float_cents: number;
    totals: Record<string, number>;
    expected_cash_cents: number;
    counted_cash_cents: number | null;
    difference_cents: number | null;
    difference_reason: string | null;
};
