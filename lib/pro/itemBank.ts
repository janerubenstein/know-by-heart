// lib/pro/itemBank.ts
//
// Typed item bank for the Patient-Reported Outcomes (PRO) system.
// Items are modeled on validated cardiac PROs: SAQ-7 (CAD), KCCQ-12 (HF),
// AFEQT (AFib), and custom items for hypertension and cross-condition use.
//
// Each item has a stable id, a rotation_order (1, 2, or 3), and response
// options with numeric values (0–100 scale). A null value means "not
// applicable / didn't try" — it contributes no score.

// ─── Types ────────────────────────────────────────────────────────────────────

export type ResponseOption = {
  label: string;
  value: number | null; // 0–100 or null for "not applicable"
};

export type PROItem = {
  id: string;
  condition: "cad" | "heart_failure" | "afib" | "hypertension" | "all";
  category: "pro_core" | "symptom_denial" | "medication_side_effects" | "diet_snapshot";
  subscale?: string; // only for pro_core items
  rotation_order: 1 | 2 | 3;
  question: string;
  response_options: ResponseOption[];
};

// ─── Shared response option scales ───────────────────────────────────────────
// Named constants to avoid repeating identical option arrays across items.

/** SAQ/KCCQ physical limitation scale — includes "I didn't try this" null */
export const LIMITATION_SCALE: ResponseOption[] = [
  { label: "Extremely limited", value: 0 },
  { label: "Quite a bit limited", value: 25 },
  { label: "Moderately limited", value: 50 },
  { label: "A little limited", value: 75 },
  { label: "Not limited at all", value: 100 },
  { label: "I didn't try this", value: null },
];

/**
 * Limitation scale without the null "didn't try" option.
 * Used at onboarding baseline where we want a real answer.
 */
export const LIMITATION_SCALE_NO_SKIP: ResponseOption[] = [
  { label: "Extremely limited", value: 0 },
  { label: "Quite a bit limited", value: 25 },
  { label: "Moderately limited", value: 50 },
  { label: "A little limited", value: 75 },
  { label: "Not limited at all", value: 100 },
];

/** SAQ angina/symptom frequency scale */
export const FREQUENCY_SCALE: ResponseOption[] = [
  { label: "4 or more times per day", value: 0 },
  { label: "1–3 times per day", value: 25 },
  { label: "3 or more times per week", value: 50 },
  { label: "1–2 times per week", value: 75 },
  { label: "Less than once a week", value: 87 },
  { label: "None", value: 100 },
];

/** SAQ quality-of-life "bothered" scale */
const BOTHERED_SCALE: ResponseOption[] = [
  { label: "Extremely", value: 0 },
  { label: "Quite a bit", value: 25 },
  { label: "Moderately", value: 50 },
  { label: "A little", value: 75 },
  { label: "Not at all", value: 100 },
];

/** Satisfaction scale (SAQ / AFEQT) */
const SATISFACTION_SCALE: ResponseOption[] = [
  { label: "Not satisfied at all", value: 0 },
  { label: "Mostly dissatisfied", value: 25 },
  { label: "Somewhat satisfied", value: 50 },
  { label: "Mostly satisfied", value: 75 },
  { label: "Completely satisfied", value: 100 },
];

/** Worry frequency scale (SAQ C3) */
const WORRY_FREQUENCY_SCALE: ResponseOption[] = [
  { label: "All the time", value: 0 },
  { label: "Most of the time", value: 25 },
  { label: "Sometimes", value: 50 },
  { label: "Rarely", value: 75 },
  { label: "Never", value: 100 },
];

/** Worried-about scale (AFEQT treatment concerns) */
const WORRY_SCALE: ResponseOption[] = [
  { label: "Extremely worried", value: 0 },
  { label: "Quite worried", value: 25 },
  { label: "Somewhat worried", value: 50 },
  { label: "A little worried", value: 75 },
  { label: "Not worried", value: 100 },
];

// ─── Full item bank ───────────────────────────────────────────────────────────

export const PRO_ITEM_BANK: PROItem[] = [

  // ── CAD · Physical Limitation (subscale 'physical_limitation') ──────────────

  {
    id: "cad_A1",
    condition: "cad",
    category: "pro_core",
    subscale: "physical_limitation",
    rotation_order: 1,
    question:
      "Since your last check-in, did chest discomfort or shortness of breath limit you from walking one block on level ground?",
    response_options: LIMITATION_SCALE,
  },
  {
    id: "cad_A2",
    condition: "cad",
    category: "pro_core",
    subscale: "physical_limitation",
    rotation_order: 2,
    question:
      "Since your last check-in, did chest discomfort or shortness of breath limit you from climbing a flight of stairs without stopping?",
    response_options: LIMITATION_SCALE,
  },
  {
    id: "cad_A3",
    condition: "cad",
    category: "pro_core",
    subscale: "physical_limitation",
    rotation_order: 3,
    question:
      "Since your last check-in, did chest discomfort or shortness of breath limit you from doing housework or yardwork?",
    response_options: LIMITATION_SCALE,
  },

  // ── CAD · Angina Frequency (subscale 'angina_frequency') ───────────────────

  {
    id: "cad_B1",
    condition: "cad",
    category: "pro_core",
    subscale: "angina_frequency",
    rotation_order: 1,
    question:
      "Since your last check-in, how often have you had chest pain, chest tightness, or pressure?",
    response_options: FREQUENCY_SCALE,
  },
  {
    id: "cad_B2",
    condition: "cad",
    category: "pro_core",
    subscale: "angina_frequency",
    rotation_order: 2,
    question:
      "If you take nitroglycerin, how often have you used it since your last check-in?",
    response_options: [
      { label: "Not prescribed nitroglycerin", value: null },
      ...FREQUENCY_SCALE,
    ],
  },
  {
    id: "cad_B3",
    condition: "cad",
    category: "pro_core",
    subscale: "angina_frequency",
    rotation_order: 3,
    question: "When chest symptoms occurred, how intense were they?",
    response_options: [
      { label: "Severe", value: 0 },
      { label: "Moderate", value: 33 },
      { label: "Mild", value: 67 },
      { label: "Barely noticeable", value: 87 },
      { label: "No symptoms occurred", value: 100 },
    ],
  },

  // ── CAD · Quality of Life (subscale 'quality_of_life') ─────────────────────

  {
    id: "cad_C1",
    condition: "cad",
    category: "pro_core",
    subscale: "quality_of_life",
    rotation_order: 1,
    question: "How much has heart disease bothered you in the past few days?",
    response_options: BOTHERED_SCALE,
  },
  {
    id: "cad_C2",
    condition: "cad",
    category: "pro_core",
    subscale: "quality_of_life",
    rotation_order: 2,
    question:
      "If you had to spend the rest of your life with your heart condition exactly the way it is now, how would you feel?",
    response_options: SATISFACTION_SCALE,
  },
  {
    id: "cad_C3",
    condition: "cad",
    category: "pro_core",
    subscale: "quality_of_life",
    rotation_order: 3,
    question: "How often do you worry about your heart condition?",
    response_options: WORRY_FREQUENCY_SCALE,
  },

  // ── Heart Failure · Physical Limitation ────────────────────────────────────

  {
    id: "hf_A1",
    condition: "heart_failure",
    category: "pro_core",
    subscale: "physical_limitation",
    rotation_order: 1,
    question:
      "Since your last check-in, did shortness of breath, fatigue, or leg swelling limit you from dressing yourself?",
    response_options: LIMITATION_SCALE,
  },
  {
    id: "hf_A2",
    condition: "heart_failure",
    category: "pro_core",
    subscale: "physical_limitation",
    rotation_order: 2,
    question:
      "Since your last check-in, did shortness of breath, fatigue, or leg swelling limit you from showering or bathing?",
    response_options: LIMITATION_SCALE,
  },
  {
    id: "hf_A3",
    condition: "heart_failure",
    category: "pro_core",
    subscale: "physical_limitation",
    rotation_order: 3,
    question:
      "Since your last check-in, did shortness of breath, fatigue, or leg swelling limit you from walking one block on level ground?",
    response_options: LIMITATION_SCALE,
  },

  // ── Heart Failure · Symptom Frequency ─────────────────────────────────────

  {
    id: "hf_B1",
    condition: "heart_failure",
    category: "pro_core",
    subscale: "symptom_frequency",
    rotation_order: 1,
    question: "Since your last check-in, how often have you had shortness of breath?",
    response_options: FREQUENCY_SCALE,
  },
  {
    id: "hf_B2",
    condition: "heart_failure",
    category: "pro_core",
    subscale: "symptom_frequency",
    rotation_order: 2,
    question:
      "How often did shortness of breath force you to sleep sitting up or with extra pillows?",
    response_options: FREQUENCY_SCALE,
  },
  {
    id: "hf_B3",
    condition: "heart_failure",
    category: "pro_core",
    subscale: "symptom_frequency",
    rotation_order: 3,
    question: "How often have you had swelling in your feet, ankles, or legs?",
    response_options: FREQUENCY_SCALE,
  },

  // ── Heart Failure · Quality of Life ───────────────────────────────────────

  {
    id: "hf_C1",
    condition: "heart_failure",
    category: "pro_core",
    subscale: "quality_of_life",
    rotation_order: 1,
    question:
      "How much has heart failure limited your enjoyment of life in the past few days?",
    response_options: BOTHERED_SCALE,
  },
  {
    id: "hf_C2",
    condition: "heart_failure",
    category: "pro_core",
    subscale: "quality_of_life",
    rotation_order: 2,
    question:
      "How often have you felt discouraged or down because of heart failure?",
    response_options: WORRY_FREQUENCY_SCALE,
  },
  {
    id: "hf_C3",
    condition: "heart_failure",
    category: "pro_core",
    subscale: "quality_of_life",
    rotation_order: 3,
    question:
      "How satisfied are you with how your heart failure is being managed right now?",
    response_options: SATISFACTION_SCALE,
  },

  // ── AFib · Symptoms ────────────────────────────────────────────────────────

  {
    id: "afib_A1",
    condition: "afib",
    category: "pro_core",
    subscale: "symptoms",
    rotation_order: 1,
    question:
      "Since your last check-in, how often have you felt your heart racing, fluttering, or skipping beats?",
    response_options: FREQUENCY_SCALE,
  },
  {
    id: "afib_A2",
    condition: "afib",
    category: "pro_core",
    subscale: "symptoms",
    rotation_order: 2,
    question: "How often have you felt short of breath?",
    response_options: FREQUENCY_SCALE,
  },
  {
    id: "afib_A3",
    condition: "afib",
    category: "pro_core",
    subscale: "symptoms",
    rotation_order: 3,
    question: "How often have you felt tired or lacking energy?",
    response_options: FREQUENCY_SCALE,
  },

  // ── AFib · Daily Activities ────────────────────────────────────────────────

  {
    id: "afib_B1",
    condition: "afib",
    category: "pro_core",
    subscale: "daily_activities",
    rotation_order: 1,
    question: "Did AFib symptoms limit you from exercising or being active?",
    response_options: LIMITATION_SCALE,
  },
  {
    id: "afib_B2",
    condition: "afib",
    category: "pro_core",
    subscale: "daily_activities",
    rotation_order: 2,
    question:
      "Did AFib symptoms limit you from doing social activities with friends or family?",
    response_options: LIMITATION_SCALE,
  },
  {
    id: "afib_B3",
    condition: "afib",
    category: "pro_core",
    subscale: "daily_activities",
    rotation_order: 3,
    question:
      "Did AFib symptoms limit you from working or doing your usual responsibilities?",
    response_options: LIMITATION_SCALE,
  },

  // ── AFib · Treatment Concerns ──────────────────────────────────────────────

  {
    id: "afib_C1",
    condition: "afib",
    category: "pro_core",
    subscale: "treatment_concerns",
    rotation_order: 1,
    question: "How worried are you about having another AFib episode?",
    response_options: WORRY_SCALE,
  },
  {
    id: "afib_C2",
    condition: "afib",
    category: "pro_core",
    subscale: "treatment_concerns",
    rotation_order: 2,
    question: "How worried are you about stroke risk from AFib?",
    response_options: WORRY_SCALE,
  },
  {
    id: "afib_C3",
    condition: "afib",
    category: "pro_core",
    subscale: "treatment_concerns",
    rotation_order: 3,
    question: "How satisfied are you with how your AFib is being managed right now?",
    response_options: SATISFACTION_SCALE,
  },

  // ── Hypertension · Symptoms ────────────────────────────────────────────────

  {
    id: "htn_A1",
    condition: "hypertension",
    category: "pro_core",
    subscale: "symptoms",
    rotation_order: 1,
    question: "Since your last check-in, how often have you had headaches?",
    response_options: FREQUENCY_SCALE,
  },
  {
    id: "htn_A2",
    condition: "hypertension",
    category: "pro_core",
    subscale: "symptoms",
    rotation_order: 2,
    question:
      "How often have you felt dizzy or lightheaded, especially when standing up?",
    response_options: FREQUENCY_SCALE,
  },
  {
    id: "htn_A3",
    condition: "hypertension",
    category: "pro_core",
    subscale: "symptoms",
    rotation_order: 3,
    question: "How often have you noticed your vision being blurry?",
    response_options: FREQUENCY_SCALE,
  },

  // ── Hypertension · Lifestyle Adherence ────────────────────────────────────

  {
    id: "htn_B1",
    condition: "hypertension",
    category: "pro_core",
    subscale: "lifestyle_adherence",
    rotation_order: 1,
    question: "Over the last 3 days, on how many days did you check your blood pressure?",
    response_options: [
      { label: "0 days", value: 0 },
      { label: "1 day", value: 33 },
      { label: "2 days", value: 67 },
      { label: "3 days", value: 100 },
    ],
  },
  {
    id: "htn_B2",
    condition: "hypertension",
    category: "pro_core",
    subscale: "lifestyle_adherence",
    rotation_order: 2,
    question:
      "Over the last 3 days, on how many days did you keep your sodium intake low?",
    response_options: [
      { label: "0 days", value: 0 },
      { label: "1 day", value: 33 },
      { label: "2 days", value: 67 },
      { label: "3 days", value: 100 },
    ],
  },
  {
    id: "htn_B3",
    condition: "hypertension",
    category: "pro_core",
    subscale: "lifestyle_adherence",
    rotation_order: 3,
    question:
      "Over the last 3 days, on how many days did you get at least 20 minutes of physical activity?",
    response_options: [
      { label: "0 days", value: 0 },
      { label: "1 day", value: 33 },
      { label: "2 days", value: 67 },
      { label: "3 days", value: 100 },
    ],
  },

  // ── Hypertension · Medication QoL ─────────────────────────────────────────

  {
    id: "htn_C1",
    condition: "hypertension",
    category: "pro_core",
    subscale: "medication_qol",
    rotation_order: 1,
    question:
      "Have you noticed any side effects from your blood pressure medications since your last check-in?",
    response_options: [
      { label: "Yes, several side effects", value: 0 },
      { label: "Yes, one or two", value: 50 },
      { label: "No side effects", value: 100 },
    ],
  },
  {
    id: "htn_C2",
    condition: "hypertension",
    category: "pro_core",
    subscale: "medication_qol",
    rotation_order: 2,
    question: "How worried are you about your blood pressure right now?",
    response_options: WORRY_SCALE,
  },
  {
    id: "htn_C3",
    condition: "hypertension",
    category: "pro_core",
    subscale: "medication_qol",
    rotation_order: 3,
    question: "How much does managing your BP affect your daily life?",
    response_options: [
      { label: "Affects everything", value: 0 },
      { label: "Affects a lot", value: 25 },
      { label: "Affects somewhat", value: 50 },
      { label: "Affects a little", value: 75 },
      { label: "Doesn't affect me", value: 100 },
    ],
  },

  // ── Symptom Denial (condition-agnostic) ────────────────────────────────────
  // Detects behaviorally-compensated decline: patients who have stopped doing
  // things rather than reporting symptoms ("moved bedroom downstairs" pattern).

  {
    id: "sx_denial_1",
    condition: "all",
    category: "symptom_denial",
    rotation_order: 1,
    question:
      "Have you avoided any activity recently because you were worried about how you'd feel?",
    response_options: [
      { label: "Yes, several activities", value: 0 },
      { label: "Yes, one or two", value: 50 },
      { label: "No, I haven't avoided activities", value: 100 },
    ],
  },
  {
    id: "sx_denial_2",
    condition: "all",
    category: "symptom_denial",
    rotation_order: 2,
    question:
      "Has anyone else taken over a household task you used to do (carrying laundry, walking the dog, yard work, grocery shopping)?",
    response_options: [
      { label: "Yes, multiple tasks", value: 0 },
      { label: "Yes, one task", value: 50 },
      { label: "No", value: 100 },
    ],
  },
  {
    id: "sx_denial_3",
    condition: "all",
    category: "symptom_denial",
    rotation_order: 3,
    question:
      "Compared to a year ago, how would you describe your overall activity level?",
    response_options: [
      { label: "Much less active", value: 0 },
      { label: "Somewhat less active", value: 33 },
      { label: "About the same", value: 67 },
      { label: "More active", value: 100 },
    ],
  },

  // ── Diet Snapshot (weekly, condition-agnostic) ─────────────────────────────

  {
    id: "diet_1",
    condition: "all",
    category: "diet_snapshot",
    rotation_order: 1,
    question:
      "In the past week, how often did you eat any of: red meat, cheese or dairy, fast food/takeout, or processed snacks?",
    response_options: [
      { label: "Most days", value: 0 },
      { label: "A few times", value: 50 },
      { label: "Rarely or never", value: 100 },
    ],
  },

  // ── Medication Side Effects (generic, shown if patient has any medications) ─

  {
    id: "med_sideeffect_generic",
    condition: "all",
    category: "medication_side_effects",
    rotation_order: 1,
    question:
      "Have you noticed any new symptoms since your last check-in that might be side effects of your medications? (For example: dizziness, cough, swelling, fatigue, muscle aches.)",
    response_options: [
      { label: "Yes, new symptoms started", value: 0 },
      { label: "Symptoms I had before are worse", value: 33 },
      { label: "Symptoms I had before are about the same", value: 67 },
      { label: "No new or worsening symptoms", value: 100 },
    ],
  },
];
