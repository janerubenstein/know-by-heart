// Shared TypeScript types and data constants.
// Keep in sync with the Supabase schema.

// ─── Account types ────────────────────────────────────────────────────────────

export type AccountType = "patient" | "provider";

export type ProviderSpecialty =
  | "Cardiologist"
  | "Primary Care"
  | "Nurse Practitioner"
  | "Other";

export const PROVIDER_SPECIALTIES: ProviderSpecialty[] = [
  "Cardiologist",
  "Primary Care",
  "Nurse Practitioner",
  "Other",
];

export type ProviderProfile = {
  user_id: string;
  full_name: string;
  specialty: ProviderSpecialty;
  practice_name: string | null;
  npi_number: string | null;
  verification_status: "unverified" | "pending" | "verified";
  verified_at: string | null;
  verification_notes: string | null;
  invite_code: string;
  created_at: string;
};

export type PatientProviderConnection = {
  id: string;
  patient_user_id: string;
  provider_user_id: string;
  connected_at: string;
  status: "active" | "inactive";
};

export type Message = {
  id: string;
  sender_user_id: string;
  recipient_user_id: string;
  content: string;
  sent_at: string;
  read_at: string | null;
  thread_id: string;
};

export type ProviderNote = {
  id: string;
  provider_user_id: string;
  patient_user_id: string;
  note: string;
  updated_at: string;
};

export type Report = {
  id: string;
  user_id: string;
  provider_user_id: string | null;
  content: string;
  date_range_from: string;
  date_range_to: string;
  generated_at: string;
};

// ─── Trends chart data shapes ─────────────────────────────────────────────────
// Defined here so TrendsCharts can be reused in the provider patient detail view.

export type WearableDataPoint = {
  date: string;       // display label, e.g. "Jan 15"
  timestamp: number;  // Unix ms — used for time-scaled x-axis
  resting_heart_rate: number | null;
  hrv_ms: number | null;
  oxygen_saturation: number | null;
  step_count: number | null;
  sleep_hours: number | null;
  flights_climbed: number | null;
  // Whoop-specific fields (null for Apple Health rows)
  recovery_score: number | null;
  strain_score: number | null;
};

export type WearableRow = {
  id: string;
  user_id: string;
  date: string;
  source: string;
  resting_heart_rate: number | null;
  hrv_ms: number | null;
  oxygen_saturation: number | null;
  step_count: number | null;
  sleep_hours: number | null;
  flights_climbed: number | null;
  // Whoop-specific fields (null for Apple Health rows)
  recovery_score: number | null;
  strain_score: number | null;
  respiratory_rate: number | null;
  skin_temp_celsius: number | null;
  sleep_performance_pct: number | null;
  created_at: string;
};

export type VitalDataPoint = {
  date: string;       // display label, e.g. "Apr 22"
  timestamp: number;  // Unix ms — used for time-scaled x-axis
  energy: number | null;
  stress: number | null;
  mood: number | null;
  sleep: number | null;
};

export type SymptomFrequency = {
  symptom: string;
  count: number;
};

export type AdherenceSummary = {
  yes: number;
  partial: number;
  no: number;
  total: number;
};

// ─── Medications ──────────────────────────────────────────────────────────────

export const MEDICATION_FREQUENCIES = [
  "Once daily",
  "Twice daily",
  "Three times daily",
  "As needed",
  "Weekly",
] as const;

export type MedicationFrequency = (typeof MEDICATION_FREQUENCIES)[number];

export type MedicationEntry = {
  name: string;
  dose: string;
  frequency: string;
  active: boolean;
  added_date: string;            // ISO date string "YYYY-MM-DD"
  discontinued_date: string | null;
};

// ─── Check-in ─────────────────────────────────────────────────────────────────

export type CheckIn = {
  id: string;
  created_at: string;
  energy_level: number | null;
  sleep_hours: number | null;
  stress_level: number | null;
  mood: number | null;
  blood_pressure_systolic: number | null;
  blood_pressure_diastolic: number | null;
  weight_lbs: number | null;
  sodium_intake: "low" | "moderate" | "high" | null;
  symptoms: string | null;
  medications_taken: string[] | null;
  medication_adherence: "yes" | "no" | "partial" | null;
  medications: string | null;
  diet_notes: string | null;
  exercise: string | null;
  additional_notes: string | null;
};

// ─── User profile ─────────────────────────────────────────────────────────────

export type UserProfile = {
  user_id: string;
  condition: string;
  medications: MedicationEntry[];
  has_pacemaker: boolean;
  created_at: string;
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
  date_of_birth: string | null;
  phone_number: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  height_inches: number | null;
  biological_sex: string | null;
};

// ─── Appointments ─────────────────────────────────────────────────────────────

export type LabValues = {
  cholesterol_ldl?: number | null;
  bp_systolic?: number | null;
  bp_diastolic?: number | null;
  bnp?: number | null;
  a1c?: number | null;
  weight_lbs?: number | null;
};

export type AppointmentSpecialty = "Cardiologist" | "Primary Care" | "Other";

export const APPOINTMENT_SPECIALTIES: AppointmentSpecialty[] = [
  "Cardiologist",
  "Primary Care",
  "Other",
];

export type Appointment = {
  id: string;
  user_id: string;
  appointment_date: string;
  specialty: AppointmentSpecialty;
  doctor_name: string | null;
  summary: string | null;
  medication_changes: string | null;
  lab_values: LabValues | null;
  doctor_instructions: string | null;
  next_appointment_date: string | null;
  created_at: string;
};

// ─── Conditions ──────────────────────────────────────────────────────────────

export const CONDITIONS = [
  "Coronary Artery Disease (CAD)",
  "Heart Failure",
  "Atrial Fibrillation (AFib)",
  "Hypertension",
  "Multiple conditions",
  "Other / Not sure",
] as const;

export type Condition = (typeof CONDITIONS)[number];

// ─── Medications by condition ─────────────────────────────────────────────────

export const MEDICATIONS_BY_CONDITION: Record<string, string[]> = {
  "Coronary Artery Disease (CAD)": [
    "Aspirin (81mg)",
    "Atorvastatin (Lipitor)",
    "Rosuvastatin (Crestor)",
    "Metoprolol",
    "Lisinopril",
    "Clopidogrel (Plavix)",
    "Nitroglycerin",
  ],
  "Heart Failure": [
    "Furosemide (Lasix)",
    "Lisinopril",
    "Carvedilol",
    "Spironolactone",
    "Digoxin",
    "Empagliflozin (Jardiance)",
    "Sacubitril/Valsartan (Entresto)",
  ],
  "Atrial Fibrillation (AFib)": [
    "Apixaban (Eliquis)",
    "Warfarin",
    "Rivaroxaban (Xarelto)",
    "Metoprolol",
    "Digoxin",
    "Amiodarone",
    "Flecainide",
  ],
  Hypertension: [
    "Lisinopril",
    "Losartan",
    "Amlodipine",
    "Hydrochlorothiazide",
    "Metoprolol",
    "Chlorthalidone",
  ],
};

const ALL_MEDICATIONS = [
  ...new Set(Object.values(MEDICATIONS_BY_CONDITION).flat()),
].sort();

export function getMedicationsForCondition(condition: string): string[] {
  return MEDICATIONS_BY_CONDITION[condition] ?? ALL_MEDICATIONS;
}

// ─── Symptoms by condition ────────────────────────────────────────────────────

export const SYMPTOMS_BY_CONDITION: Record<string, string[]> = {
  "Coronary Artery Disease (CAD)": [
    "Chest pain or pressure",
    "Shortness of breath",
    "Fatigue",
    "Left arm or jaw pain",
    "Dizziness",
    "Heart palpitations",
    "Sweating",
  ],
  "Heart Failure": [
    "Shortness of breath",
    "Leg or ankle swelling",
    "Fatigue",
    "Persistent cough",
    "Rapid weight gain",
    "Reduced exercise tolerance",
    "Dizziness",
  ],
  "Atrial Fibrillation (AFib)": [
    "Palpitations or fluttering",
    "Irregular heartbeat",
    "Fatigue",
    "Shortness of breath",
    "Chest discomfort",
    "Dizziness",
    "Anxiety",
  ],
  Hypertension: [
    "Headache",
    "Dizziness",
    "Blurred vision",
    "Shortness of breath",
    "Chest pain",
    "Nosebleed",
    "Fatigue",
  ],
};

const ALL_SYMPTOMS = [
  ...new Set(Object.values(SYMPTOMS_BY_CONDITION).flat()),
].sort();

export function getSymptomsForCondition(condition: string): string[] {
  return SYMPTOMS_BY_CONDITION[condition] ?? ALL_SYMPTOMS;
}

export const CARDIAC_SYMPTOMS = ALL_SYMPTOMS;

// ─── Clinical report JSON shape (returned by /api/generate-report) ────────────

export type ReportData = {
  patient_summary: {
    name: string | null;
    patient_context: string | null; // e.g. "67yo · CAD · Last visit: Oct 22, 2025 (LDL 68)"
    condition: string;
    has_pacemaker: boolean;
    date_range: string;
    check_in_count: number;
    days_covered: number;
  };
  key_averages: {
    energy: number | null;
    stress: number | null;
    mood: number | null;
    sleep_hours: number | null;
    bp_systolic: number | null;
    bp_diastolic: number | null;
    medication_adherence_pct: number | null;
  };
  wearable_averages: {
    resting_hr: number | null;
    hrv_ms: number | null;
    spo2_pct: number | null;
    avg_daily_steps: number | null;
  };
  symptom_frequency: { symptom: string; count: number }[];
  notable_concerns: string[];
  positive_findings: string[];
  one_line_summary: string;
  suggested_next_steps: string | null; // 3-sentence max, LLM-generated clinical actions
};

// Per-day data point used by the report timeline and supporting charts.
// Separate from VitalDataPoint to include BP and symptom flag without
// changing the shape that TrendsCharts already consumes.
export type ReportVitalPoint = {
  date: string;       // display label, e.g. "Jan 15"
  timestamp: number;  // Unix ms — used for time-scaled x-axis
  energy: number | null;
  stress: number | null;
  sleep: number | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  hasSymptoms: boolean;
};

export type ReportChartData = {
  vitalPoints: ReportVitalPoint[];
  wearableData: WearableDataPoint[]; // reuse existing type from above
};

// ─── PRO (Patient-Reported Outcomes) ─────────────────────────────────────────

/** A single PRO answer to persist — item_id + raw 0–100 value (null = N/A). */
export type PROResponseInput = {
  item_id: string;
  value: number | null;
};

/** Row shape returned from the pro_responses table. */
export type PROResponseRow = {
  id: string;
  user_id: string;
  check_in_id: string;
  item_id: string;
  value: number | null;
  created_at: string;
};

/** Input shape for saving an activity baseline. */
export type ActivityBaselineInput = {
  baseline_period: "one_year_ago" | "most_recent_quarter";
  most_active_description: string;
  could_walk_one_block: number | null;
  could_climb_one_flight: number | null;
  could_carry_groceries: number | null;
  could_do_housework: number | null;
  notes: string;
};

// ─── PRO Scoring ──────────────────────────────────────────────────────────────

/** The scored output of a 14-day PRO window. */
export type ComputedScore = {
  composite_score: number | null;          // 0–100, null if insufficient data
  subscale_scores: Record<string, number | null>;           // keyed by subscale id
  baseline_subscale_scores_30d: Record<string, number | null>; // 30-day baseline per subscale
  items_answered: number;                  // distinct core items answered in last 14 days
  items_total: number;                     // always 9
  baseline_30d: number | null;             // 30-day composite (for delta)
  trend_direction: "improving" | "worsening" | "stable" | null;
  window_start: string;                    // YYYY-MM-DD
  window_end: string;                      // YYYY-MM-DD
};

/** One data point from pro_scores history — for sparklines. */
export type ProScorePoint = {
  composite_score: number | null;
  computed_at: string;
};

/** An individual pro_response enriched with question text and response label. */
export type ProResponseDetail = {
  item_id: string;
  question: string;
  response_label: string;
  response_value: number | null;
  created_at: string;
};
