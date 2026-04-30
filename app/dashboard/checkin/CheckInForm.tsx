"use client";

// CheckInForm — profile-aware multi-step check-in form.
// Steps: 1) Vitals  2) Daily Function  3) Symptoms  4) Medications  5) Notes
//
// Supports two modes:
//   - New entry: calls saveCheckIn; handles race condition if another tab already saved.
//   - Edit mode: pre-filled from existingEntry, calls updateCheckIn(existingId, ...).
//
// Daily Function (step 2): 3 behavior-anchored PRO items selected by the rotation
// algorithm. Patient must answer all 3 or click "Skip these questions" to proceed.
// Answers are saved as pro_responses rows linked to the check-in.
//
// Quarterly baseline modal: shown after a successful save when the patient's
// activity baseline is overdue (>90 days since last, or never set).

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  saveCheckIn,
  updateCheckIn,
  getProItemsForCheckIn,
  saveActivityBaseline,
} from "./actions";
import {
  getSymptomsForCondition,
  type UserProfile,
  type MedicationEntry,
  type CheckIn,
  type ActivityBaselineInput,
} from "@/lib/types";
import type { PROItem, ResponseOption } from "@/lib/pro/itemBank";
import { LIMITATION_SCALE_NO_SKIP } from "@/lib/pro/itemBank";

const TOTAL_STEPS = 5;
const STEP_LABELS = ["Vitals", "Daily Function", "Symptoms", "Medications", "Notes"];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatPreviousCheckIn(iso: string): { label: string; daysAgo: number } {
  const prev = new Date(iso);
  const now = new Date();
  const daysAgo = Math.max(0, Math.floor((now.getTime() - prev.getTime()) / 86400000));
  const label = prev.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return { label, daysAgo };
}

// ─── Step indicator ───────────────────────────────────────────────────────────

function StepIndicator({ step }: { step: number }) {
  return (
    <div className="mb-8">
      <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden mb-4">
        <div
          className="h-full rounded-full bg-rose-400 transition-all duration-500"
          style={{ width: `${((step - 1) / (TOTAL_STEPS - 1)) * 100}%` }}
        />
      </div>
      <div className="flex justify-between">
        {STEP_LABELS.map((label, i) => {
          const n = i + 1;
          const done = n < step;
          const active = n === step;
          return (
            <div key={n} className="flex flex-col items-center gap-1">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-sm font-semibold transition-colors ${
                  done
                    ? "bg-rose-500 text-white"
                    : active
                    ? "bg-rose-100 text-rose-600 ring-2 ring-rose-400"
                    : "bg-gray-100 text-gray-400"
                }`}
              >
                {done ? "✓" : n}
              </div>
              <span
                className={`text-sm hidden sm:block ${
                  active ? "text-rose-600 font-medium" : "text-gray-400"
                }`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Slider with live colored value badge ─────────────────────────────────────

function SliderWithValue({
  id,
  label,
  description,
  value,
  onChange,
  lowLabel,
  highLabel,
  invertColor = false,
}: {
  id: string;
  label: string;
  description?: string;
  value: number;
  onChange: (v: number) => void;
  lowLabel: string;
  highLabel: string;
  invertColor?: boolean;
}) {
  const pct = (value - 1) / 9;
  const isGood = invertColor ? pct < 0.4 : pct > 0.6;
  const isMid = pct >= 0.35 && pct <= 0.65;
  // For inverted sliders (stress), high values are bad → always red in the fallthrough.
  const valueColor = isGood
    ? "bg-emerald-100 text-emerald-700"
    : isMid
    ? "bg-amber-100 text-amber-700"
    : "bg-rose-100 text-rose-600";

  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <label htmlFor={id} className="block text-lg font-medium text-gray-800">
            {label}
          </label>
          {description && <p className="text-base text-gray-400 mt-0.5">{description}</p>}
        </div>
        <span
          className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-xl font-bold ${valueColor}`}
        >
          {value}
        </span>
      </div>
      <input
        id={id}
        name={id}
        type="range"
        min={1}
        max={10}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 rounded-full accent-rose-500 cursor-pointer"
      />
      <div className="flex justify-between text-sm text-gray-400">
        <span>{lowLabel}</span>
        <span>{highLabel}</span>
      </div>
    </div>
  );
}

// ─── Symptom tag ──────────────────────────────────────────────────────────────

function SymptomTag({
  label,
  selected,
  onToggle,
}: {
  label: string;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      className={`rounded-full px-4 py-3 text-lg font-medium border transition-all ${
        selected
          ? "bg-rose-50 border-rose-400 text-rose-700"
          : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50"
      }`}
    >
      {selected ? "✓ " : ""}
      {label}
    </button>
  );
}

// ─── Textarea field ───────────────────────────────────────────────────────────

function TextAreaField({
  id,
  label,
  placeholder,
  value,
  onChange,
  rows = 3,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-lg font-medium text-gray-700">
        {label}
        <span className="ml-1.5 text-sm font-normal text-gray-400">Optional</span>
      </label>
      <textarea
        id={id}
        name={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-base text-gray-900 shadow-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 resize-none placeholder:text-gray-300"
      />
    </div>
  );
}

// ─── Sodium toggle ────────────────────────────────────────────────────────────

function SodiumToggle({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const options = [
    { value: "low", label: "Low", desc: "Mostly home-cooked, little salt" },
    { value: "moderate", label: "Moderate", desc: "Some processed or restaurant food" },
    { value: "high", label: "High", desc: "Lots of salty/processed food" },
  ];
  return (
    <div className="space-y-1.5">
      <p className="text-lg font-medium text-gray-800">
        Which of the following most accurately describes your diet since your last check-in?
        <span className="ml-1.5 text-sm font-normal text-gray-400">Optional</span>
      </p>
      <div className="flex gap-2">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(value === opt.value ? "" : opt.value)}
            aria-pressed={value === opt.value}
            className={`flex-1 rounded-xl border-2 py-3 px-2 text-center transition-all ${
              value === opt.value
                ? "border-rose-400 bg-rose-50"
                : "border-gray-200 bg-white hover:border-gray-300"
            }`}
          >
            <div
              className={`text-sm font-semibold ${
                value === opt.value ? "text-rose-700" : "text-gray-700"
              }`}
            >
              {opt.desc}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── PRO response card ────────────────────────────────────────────────────────
// Renders one PRO item: question + radio-button option cards.

function PROItemCard({
  item,
  selectedValue,
  onSelect,
}: {
  item: PROItem;
  selectedValue: number | null | undefined; // undefined = not yet answered
  onSelect: (value: number | null) => void;
}) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm space-y-3">
      <p className="text-lg font-medium text-gray-800 leading-snug">{item.question}</p>
      <div className="space-y-2">
        {item.response_options.map((opt: ResponseOption) => {
          const isSelected =
            selectedValue !== undefined &&
            selectedValue === opt.value;
          return (
            <button
              key={opt.label}
              type="button"
              onClick={() => onSelect(opt.value)}
              aria-pressed={isSelected}
              className={`w-full text-left rounded-xl border-2 px-4 py-3 text-base transition-all ${
                isSelected
                  ? "border-rose-400 bg-rose-50 text-rose-800 font-medium"
                  : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50"
              }`}
            >
              {isSelected && <span className="mr-2 text-rose-500">✓</span>}
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Baseline activity scale selector ────────────────────────────────────────
// Used in both the onboarding baseline step and the quarterly modal.

function ActivityScaleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-base font-medium text-gray-700">{label}</p>
      <div className="flex flex-col gap-1.5">
        {LIMITATION_SCALE_NO_SKIP.map((opt) => {
          const isSelected = value === opt.value;
          return (
            <button
              key={opt.label}
              type="button"
              onClick={() => onChange(opt.value as number)}
              className={`w-full text-left rounded-lg border px-4 py-3 text-base transition-all ${
                isSelected
                  ? "border-rose-400 bg-rose-50 text-rose-800 font-medium"
                  : "border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50"
              }`}
            >
              {isSelected && <span className="mr-1.5 text-rose-500">✓</span>}
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Quarterly baseline modal ─────────────────────────────────────────────────

function BaselineModal({
  onClose,
  onSubmit,
  isPending,
}: {
  onClose: () => void;
  onSubmit: (data: Omit<ActivityBaselineInput, "baseline_period">) => void;
  isPending: boolean;
}) {
  const [q1, setQ1] = useState("");
  const [activities, setActivities] = useState<Record<string, number | null>>({
    walk: null,
    climb: null,
    carry: null,
    housework: null,
  });
  const [q3, setQ3] = useState("");

  const activityItems: { key: string; label: string }[] = [
    { key: "walk",     label: "Walk one block on level ground" },
    { key: "climb",    label: "Climb one flight of stairs" },
    { key: "carry",    label: "Carry groceries from car to kitchen" },
    { key: "housework", label: "Do typical housework (dishes, vacuuming, laundry)" },
  ];

  const allAnswered = activityItems.every((a) => activities[a.key] !== null);

  function handleSubmit() {
    if (!allAnswered) return;
    onSubmit({
      most_active_description: q1,
      could_walk_one_block: activities.walk,
      could_climb_one_flight: activities.climb,
      could_carry_groceries: activities.carry,
      could_do_housework: activities.housework,
      notes: q3,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">How are you doing overall?</h2>
          <p className="text-base text-gray-500 mt-1">
            It&apos;s been a few months — let&apos;s check in on how your overall activity is going
            compared to a few months ago. This helps your care team see meaningful changes over time.
          </p>
        </div>

        {/* Q1 — most active thing */}
        <div className="space-y-1.5">
          <label className="block text-base font-medium text-gray-700">
            About a year ago, what was the most physically active thing you&apos;d typically do in a
            week?
            <span className="ml-1.5 text-sm font-normal text-gray-400">Optional</span>
          </label>
          <input
            type="text"
            value={q1}
            onChange={(e) => setQ1(e.target.value)}
            placeholder="e.g. Walk to the park, swim twice a week, golf on weekends"
            className="w-full rounded-xl border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
          />
        </div>

        {/* Q2 — activity limitation items */}
        <div className="space-y-4">
          <p className="text-base font-medium text-gray-700">
            A year ago, could you do each of these without difficulty?
          </p>
          {activityItems.map((a) => (
            <ActivityScaleRow
              key={a.key}
              label={a.label}
              value={activities[a.key] ?? null}
              onChange={(v) => setActivities((prev) => ({ ...prev, [a.key]: v }))}
            />
          ))}
        </div>

        {/* Q3 — free text */}
        <div className="space-y-1.5">
          <label className="block text-base font-medium text-gray-700">
            Anything else about how you used to feel that would help your care team?
            <span className="ml-1.5 text-sm font-normal text-gray-400">Optional</span>
          </label>
          <textarea
            rows={3}
            value={q3}
            onChange={(e) => setQ3(e.target.value)}
            placeholder="e.g. Used to do yard work every weekend with no trouble."
            className="w-full rounded-xl border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 resize-none"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="flex-1 rounded-xl border border-gray-200 px-4 py-3 text-base font-medium text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            Skip for now
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!allAnswered || isPending}
            className="flex-1 rounded-xl bg-rose-500 px-4 py-3 text-base font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isPending ? "Saving…" : "Save & continue →"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main form ────────────────────────────────────────────────────────────────

export default function CheckInForm({
  profile,
  checkInDate,
  existingEntry,
  previousCheckInAt,
  isToday,
}: {
  profile: UserProfile | null;
  checkInDate: string;
  existingEntry: CheckIn | null;
  previousCheckInAt: string | null;
  isToday: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Track if we're in edit mode (existing row id to UPDATE instead of INSERT)
  const [existingId, setExistingId] = useState<string | null>(existingEntry?.id ?? null);

  // ── Step 1: Vitals — initialized from existingEntry when editing ─────────────
  const [energy, setEnergy] = useState(() => existingEntry?.energy_level ?? 5);
  const [sleep, setSleep] = useState(() => existingEntry?.sleep_hours ?? 7);
  const [stress, setStress] = useState(() => existingEntry?.stress_level ?? 5);
  const [mood, setMood] = useState(() => existingEntry?.mood ?? 5);
  const [systolic, setSystolic] = useState(() =>
    existingEntry?.blood_pressure_systolic != null
      ? String(existingEntry.blood_pressure_systolic)
      : ""
  );
  const [diastolic, setDiastolic] = useState(() =>
    existingEntry?.blood_pressure_diastolic != null
      ? String(existingEntry.blood_pressure_diastolic)
      : ""
  );
  const [weight, setWeight] = useState(() =>
    existingEntry?.weight_lbs != null ? String(existingEntry.weight_lbs) : ""
  );
  const [sodium, setSodium] = useState(() => existingEntry?.sodium_intake ?? "");

  // ── Step 2: Daily Function (PRO items) ──────────────────────────────────────
  // proItems: null = loading, [] = failed/empty
  const [proItems, setProItems] = useState<PROItem[] | null>(null);
  // Map of item_id → selected value (undefined key = not yet answered)
  const [proAnswers, setProAnswers] = useState<Map<string, number | null>>(new Map());
  const [skippedDailyFunction, setSkippedDailyFunction] = useState(false);

  // Load PRO items once on mount
  useEffect(() => {
    getProItemsForCheckIn().then(setProItems).catch(() => setProItems([]));
  }, []);

  const proStepComplete =
    skippedDailyFunction ||
    (proItems !== null &&
      proItems.length > 0 &&
      proItems.every((item) => proAnswers.has(item.id)));

  function handleProAnswer(itemId: string, value: number | null) {
    setProAnswers((prev) => new Map(prev).set(itemId, value));
  }

  // ── Step 3: Symptoms ─────────────────────────────────────────────────────────
  const symptomList = getSymptomsForCondition(profile?.condition ?? "");
  const [selectedSymptoms, setSelectedSymptoms] = useState<Set<string>>(
    () =>
      new Set(
        existingEntry?.symptoms
          ?.split(",")
          .map((s) => s.trim())
          .filter(Boolean) ?? []
      )
  );

  function toggleSymptom(s: string) {
    setSelectedSymptoms((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
  }

  // ── Step 4: Medications ──────────────────────────────────────────────────────
  const profileMeds = ((profile?.medications ?? []) as MedicationEntry[]).filter((m) => m.active);
  const [medicationsTaken, setMedicationsTaken] = useState<Set<string>>(
    () => new Set(existingEntry?.medications_taken ?? [])
  );
  const [genericAdherence, setGenericAdherence] = useState<"yes" | "no" | "partial" | null>(
    () => existingEntry?.medication_adherence ?? null
  );
  const [medicationNotes, setMedicationNotes] = useState(() => existingEntry?.medications ?? "");
  const [diet, setDiet] = useState(() => existingEntry?.diet_notes ?? "");
  const [exercise, setExercise] = useState(() => existingEntry?.exercise ?? "");

  function toggleMedTaken(med: string) {
    setMedicationsTaken((prev) => {
      const next = new Set(prev);
      if (next.has(med)) next.delete(med);
      else next.add(med);
      return next;
    });
  }

  // ── Step 5: Notes ────────────────────────────────────────────────────────────
  const [additionalNotes, setAdditionalNotes] = useState(
    () => existingEntry?.additional_notes ?? ""
  );

  // ── Quarterly baseline modal ──────────────────────────────────────────────────
  const [showBaselineModal, setShowBaselineModal] = useState(false);
  const [baselinePending, setBaselinePending] = useState(false);

  // ── Populate all fields from a CheckIn (used after race condition) ────────────
  function populateFromEntry(entry: CheckIn) {
    setExistingId(entry.id);
    setEnergy(entry.energy_level ?? 5);
    setSleep(entry.sleep_hours ?? 7);
    setStress(entry.stress_level ?? 5);
    setMood(entry.mood ?? 5);
    setSystolic(
      entry.blood_pressure_systolic != null ? String(entry.blood_pressure_systolic) : ""
    );
    setDiastolic(
      entry.blood_pressure_diastolic != null ? String(entry.blood_pressure_diastolic) : ""
    );
    setWeight(entry.weight_lbs != null ? String(entry.weight_lbs) : "");
    setSodium(entry.sodium_intake ?? "");
    setSelectedSymptoms(
      new Set(
        entry.symptoms
          ?.split(",")
          .map((s) => s.trim())
          .filter(Boolean) ?? []
      )
    );
    setMedicationsTaken(new Set(entry.medications_taken ?? []));
    setGenericAdherence(entry.medication_adherence ?? null);
    setMedicationNotes(entry.medications ?? "");
    setDiet(entry.diet_notes ?? "");
    setExercise(entry.exercise ?? "");
    setAdditionalNotes(entry.additional_notes ?? "");
    // Reset PRO state — answers are stored per check-in and aren't pre-populated on edit
    setProAnswers(new Map());
    setSkippedDailyFunction(false);
  }

  // ── Build FormData from current state ─────────────────────────────────────────
  function buildFormData() {
    const formData = new FormData();
    formData.set("checkin_date", checkInDate);
    formData.set("energy_level", String(energy));
    formData.set("sleep_hours", String(sleep));
    formData.set("stress_level", String(stress));
    formData.set("mood_level", String(mood));
    if (systolic) formData.set("blood_pressure_systolic", systolic);
    if (diastolic) formData.set("blood_pressure_diastolic", diastolic);
    if (weight) formData.set("weight_lbs", weight);
    if (sodium) formData.set("sodium_intake", sodium);
    formData.set("symptoms", Array.from(selectedSymptoms).join(","));
    formData.set("medications_taken", JSON.stringify(Array.from(medicationsTaken)));
    formData.set("profile_meds_count", String(profileMeds.length));
    if (profileMeds.length === 0 && genericAdherence) {
      formData.set("medication_adherence", genericAdherence);
    }
    formData.set("medications", medicationNotes);
    formData.set("diet_notes", diet);
    formData.set("exercise", exercise);
    formData.set("additional_notes", additionalNotes);

    // Include PRO answers unless the patient skipped the Daily Function step
    if (!skippedDailyFunction && proAnswers.size > 0) {
      const proList = Array.from(proAnswers.entries()).map(([item_id, value]) => ({
        item_id,
        value,
      }));
      formData.set("pro_responses", JSON.stringify(proList));
    }

    return formData;
  }

  // ── After successful save: show baseline modal or redirect ────────────────────
  function handleSaveSuccess(baselineDue: boolean) {
    if (baselineDue) {
      setShowBaselineModal(true);
    } else {
      router.push("/dashboard?success=1");
    }
  }

  // ── Submit handler — branches on edit vs. new ─────────────────────────────────
  function handleSubmit() {
    setError(null);
    const formData = buildFormData();

    startTransition(async () => {
      if (existingId) {
        const result = await updateCheckIn(existingId, formData);
        if ("success" in result && result.success) {
          handleSaveSuccess(result.baselineDue);
        } else if ("error" in result) {
          setError(result.error);
        }
      } else {
        const result = await saveCheckIn(formData);
        if ("success" in result && result.success) {
          handleSaveSuccess(result.baselineDue);
        } else if ("raceCondition" in result && result.raceCondition) {
          if (result.existingEntry) populateFromEntry(result.existingEntry);
          setToast(result.toast);
          setStep(1);
        } else if ("error" in result) {
          setError(result.error);
        }
      }
    });
  }

  // ── Baseline modal submit ─────────────────────────────────────────────────────
  async function handleBaselineSubmit(
    data: Omit<ActivityBaselineInput, "baseline_period">
  ) {
    setBaselinePending(true);
    await saveActivityBaseline({ ...data, baseline_period: "most_recent_quarter" });
    setBaselinePending(false);
    setShowBaselineModal(false);
    router.push("/dashboard?success=1");
  }

  // ── Derived display values ────────────────────────────────────────────────────
  const adherenceSummary =
    profileMeds.length > 0
      ? `${medicationsTaken.size}/${profileMeds.length} taken`
      : genericAdherence ?? "not recorded";

  const riskAlerts: string[] = [];
  if (systolic && diastolic) {
    const sys = Number(systolic);
    const dia = Number(diastolic);
    if (Number.isFinite(sys) && Number.isFinite(dia) && (sys >= 180 || dia >= 120)) {
      riskAlerts.push("Blood pressure appears dangerously high.");
    }
  }
  if (stress >= 9 || mood <= 2 || energy <= 2) {
    riskAlerts.push("Your overall wellbeing score suggests you may need support today.");
  }
  if (
    selectedSymptoms.has("Chest pain or pressure") ||
    selectedSymptoms.has("Shortness of breath") ||
    selectedSymptoms.has("Left arm or jaw pain")
  ) {
    riskAlerts.push("Symptoms include potential cardiac warning signs.");
  }

  const lastCheckIn = previousCheckInAt ? formatPreviousCheckIn(previousCheckInAt) : null;

  const checkInDateLabel = new Date(`${checkInDate}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div>
      {/* ── Quarterly baseline modal ── */}
      {showBaselineModal && (
        <BaselineModal
          onClose={() => {
            setShowBaselineModal(false);
            router.push("/dashboard?success=1");
          }}
          onSubmit={handleBaselineSubmit}
          isPending={baselinePending}
        />
      )}

      {/* ── Toast: race condition notice ── */}
      {toast && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-base text-amber-800">{toast}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="flex-shrink-0 text-amber-500 hover:text-amber-700 text-xl leading-none"
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}

      {/* ── Banner: already checked in for this date ── */}
      {existingId && isToday && (
        <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
          <p className="text-base font-medium text-blue-800">
            You&apos;ve already logged a check-in for today.
          </p>
          <p className="text-sm text-blue-600 mt-0.5">
            Your previous responses are loaded below — make any changes and save.
          </p>
        </div>
      )}

      {/* ── "Since your last check-in" intro ── */}
      {lastCheckIn ? (
        <p className="mb-5 text-base text-gray-500">
          Since your last check-in on{" "}
          <span className="font-medium text-gray-700">{lastCheckIn.label}</span>
          {lastCheckIn.daysAgo > 0 && (
            <span className="text-gray-400">
              {" "}({lastCheckIn.daysAgo === 1 ? "1 day ago" : `${lastCheckIn.daysAgo} days ago`})
            </span>
          )}
        </p>
      ) : (
        !existingId && (
          <p className="mb-5 text-base text-gray-500">
            Welcome to your first check-in! This will help your care team understand your health
            over time.
          </p>
        )
      )}

      <StepIndicator step={step} />

      {/* ── Step 1: Vitals ── */}
      {step === 1 && (
        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-7">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              How have you been since your last check-in?
            </h2>
            <p className="text-base text-gray-400 mt-0.5">
              {existingId ? "Editing entry for" : "Check-in date"}:{" "}
              {checkInDateLabel}
            </p>
          </div>

          <SliderWithValue
            id="energy_level"
            label="How has your energy been since your last check-in?"
            value={energy}
            onChange={setEnergy}
            lowLabel="Very low"
            highLabel="Feeling good"
          />

          <SliderWithValue
            id="stress_level"
            label="How much pressure or anxiety have you been carrying since your last check-in?"
            value={stress}
            onChange={setStress}
            lowLabel="Very calm"
            highLabel="Very stressed"
            invertColor
          />

          <SliderWithValue
            id="mood_level"
            label="How would you describe your overall emotional state since your last check-in?"
            value={mood}
            onChange={setMood}
            lowLabel="Low"
            highLabel="Good"
          />

          {/* Average sleep */}
          <div className="space-y-2">
            <label htmlFor="sleep_hours" className="block text-lg font-medium text-gray-800">
              Average nightly sleep since your last check-in
              <span className="ml-1.5 text-sm font-normal text-gray-400">Optional</span>
            </label>
            <div className="flex items-center gap-3">
              <input
                id="sleep_hours"
                name="sleep_hours"
                type="number"
                min={0}
                max={24}
                step={0.5}
                value={sleep}
                onChange={(e) => setSleep(Number(e.target.value))}
                className="w-24 rounded-xl border border-gray-200 px-4 py-3 text-center text-xl font-semibold text-gray-900 shadow-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
              />
              <span className="text-base text-gray-400">hours</span>
            </div>
          </div>

          {/* Blood pressure — point-in-time */}
          <div className="space-y-2">
            <p className="text-lg font-medium text-gray-800">
              Most recent blood pressure reading
              <span className="ml-1.5 text-sm font-normal text-gray-400">Optional</span>
            </p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={60}
                max={250}
                placeholder="120"
                value={systolic}
                onChange={(e) => setSystolic(e.target.value)}
                className="w-24 rounded-xl border border-gray-200 px-4 py-3 text-center text-lg text-gray-900 shadow-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
              />
              <span className="text-gray-400 font-medium">/</span>
              <input
                type="number"
                min={40}
                max={150}
                placeholder="80"
                value={diastolic}
                onChange={(e) => setDiastolic(e.target.value)}
                className="w-24 rounded-xl border border-gray-200 px-4 py-3 text-center text-lg text-gray-900 shadow-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
              />
              <span className="text-sm text-gray-400">mmHg</span>
            </div>
          </div>

          {/* Weight — point-in-time */}
          <div className="space-y-2">
            <label htmlFor="weight_lbs" className="block text-lg font-medium text-gray-800">
              Most recent weight (lbs)
              <span className="ml-1.5 text-sm font-normal text-gray-400">Optional</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="weight_lbs"
                type="number"
                min={50}
                max={600}
                step={0.1}
                placeholder="165"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="w-28 rounded-xl border border-gray-200 px-4 py-3 text-center text-lg text-gray-900 shadow-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
              />
              <span className="text-sm text-gray-400">lbs</span>
            </div>
          </div>

          {/* Sodium */}
          <SodiumToggle value={sodium} onChange={setSodium} />
        </div>
      )}

      {/* ── Step 2: Daily Function (PRO items) ── */}
      {step === 2 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Daily Function</h2>
            <p className="text-base text-gray-400 mt-1 leading-relaxed">
              A few quick questions about how you&apos;ve been doing day-to-day. Your answers help
              your care team understand changes in your condition over time.
            </p>
          </div>

          {proItems === null ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <p className="text-base text-gray-400 text-center py-4">Loading questions…</p>
            </div>
          ) : proItems.length === 0 ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <p className="text-base text-gray-400 text-center py-4">
                No questions available — tap Continue to proceed.
              </p>
            </div>
          ) : (
            <>
              {proItems.map((item) => (
                <PROItemCard
                  key={item.id}
                  item={item}
                  selectedValue={
                    proAnswers.has(item.id) ? proAnswers.get(item.id) : undefined
                  }
                  onSelect={(value) => handleProAnswer(item.id, value)}
                />
              ))}

              {/* Skip link */}
              {!skippedDailyFunction && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSkippedDailyFunction(true);
                      setProAnswers(new Map());
                    }}
                    className="text-sm text-gray-400 hover:text-gray-600 underline underline-offset-2 transition-colors"
                  >
                    Skip these questions
                  </button>
                </div>
              )}

              {skippedDailyFunction && (
                <p className="text-center text-sm text-gray-400 pt-1">
                  Skipped — tap Continue to proceed.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* ── Step 3: Symptoms ── */}
      {step === 3 && (
        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              Any symptoms since your last check-in?
            </h2>
            <p className="text-base text-gray-400 mt-0.5">
              Have you had any of the following symptoms since your last check-in? Check all that
              apply.
              {profile?.condition && ` Showing symptoms common for ${profile.condition}.`}
              {" "}It&apos;s okay if none do — that&apos;s good news.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {symptomList.map((symptom) => (
              <SymptomTag
                key={symptom}
                label={symptom}
                selected={selectedSymptoms.has(symptom)}
                onToggle={() => toggleSymptom(symptom)}
              />
            ))}
          </div>

          {selectedSymptoms.size === 0 && (
            <p className="text-base text-emerald-600 bg-emerald-50 rounded-xl px-4 py-3">
              No symptoms selected — that&apos;s worth noting too.
            </p>
          )}
        </div>
      )}

      {/* ── Step 4: Medications & Lifestyle ── */}
      {step === 4 && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-5">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                Medications since your last check-in
              </h2>
              <p className="text-base text-gray-400 mt-0.5">
                {profileMeds.length > 0
                  ? "Since your last check-in, check off each medication you took."
                  : "Since your last check-in, did you take all your medications?"}
              </p>
            </div>

            {profileMeds.length > 0 ? (
              <div className="space-y-2">
                {profileMeds.map((med) => {
                  const taken = medicationsTaken.has(med.name);
                  const label = [
                    med.name,
                    med.dose && med.frequency
                      ? `${med.dose}, ${med.frequency.toLowerCase()}`
                      : med.dose || med.frequency.toLowerCase() || null,
                  ]
                    .filter(Boolean)
                    .join(" — ");
                  return (
                    <label
                      key={med.name}
                      className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 cursor-pointer transition-all ${
                        taken
                          ? "border-emerald-300 bg-emerald-50"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={taken}
                        onChange={() => toggleMedTaken(med.name)}
                        className="w-4 h-4 rounded accent-emerald-500"
                      />
                      <span
                        className={`text-base ${
                          taken ? "text-emerald-800 font-medium" : "text-gray-700"
                        }`}
                      >
                        {label}
                      </span>
                    </label>
                  );
                })}
                {medicationsTaken.size === profileMeds.length && profileMeds.length > 0 && (
                  <p className="text-base text-emerald-600 bg-emerald-50 rounded-xl px-4 py-3">
                    All medications taken — great job.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex gap-3">
                {[
                  {
                    value: "yes" as const,
                    label: "Every dose",
                    desc: "All doses taken on schedule",
                    icon: "✅",
                  },
                  {
                    value: "partial" as const,
                    label: "Most doses",
                    desc: "Missed one or two",
                    icon: "⚠️",
                  },
                  {
                    value: "no" as const,
                    label: "Missed some",
                    desc: "Skipped several or all",
                    icon: "❌",
                  },
                ].map(({ value, label, desc, icon }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setGenericAdherence(value)}
                    aria-pressed={genericAdherence === value}
                    className={`flex-1 rounded-xl border-2 p-4 text-left transition-all ${
                      genericAdherence === value
                        ? "border-rose-400 bg-rose-50"
                        : "border-gray-200 bg-white hover:border-gray-300"
                    }`}
                  >
                    <div className="text-xl mb-1">{icon}</div>
                    <div
                      className={`text-base font-semibold ${
                        genericAdherence === value ? "text-rose-700" : "text-gray-800"
                      }`}
                    >
                      {label}
                    </div>
                    <div className="text-sm text-gray-400 mt-0.5">{desc}</div>
                  </button>
                ))}
              </div>
            )}

            <TextAreaField
              id="medications"
              label="Medication notes"
              placeholder="Any changes to prescriptions, side effects, or questions for your doctor?"
              value={medicationNotes}
              onChange={setMedicationNotes}
              rows={2}
            />
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-5">
            <h2 className="text-xl font-semibold text-gray-900">Lifestyle</h2>
            <TextAreaField
              id="diet_notes"
              label="Diet since your last check-in"
              placeholder="What have you been eating and drinking? Any high-sodium foods, alcohol, or changes from your usual routine?"
              value={diet}
              onChange={setDiet}
            />
            <TextAreaField
              id="exercise"
              label="Activity & exercise"
              placeholder="Any physical activity since your last check-in? How did it feel — were you able to keep up your usual pace?"
              value={exercise}
              onChange={setExercise}
            />
          </div>
        </div>
      )}

      {/* ── Step 5: Notes & Submit ── */}
      {step === 5 && (
        <div className="space-y-5">
          {riskAlerts.length > 0 && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="text-base font-semibold text-red-700">Safety alert</p>
              <ul className="mt-1 list-disc pl-5 text-base text-red-700 space-y-1">
                {riskAlerts.map((alert) => (
                  <li key={alert}>{alert}</li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-red-700">
                If symptoms are severe (chest pain, trouble breathing, fainting, or confusion), call
                emergency services now.
              </p>
            </div>
          )}

          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Anything else to note?</h2>
              <p className="text-base text-gray-400 mt-0.5">
                Anything your care team should know — mood, environment, stressors, unusual events.
              </p>
            </div>
            <TextAreaField
              id="additional_notes"
              label="Notes about how you've been feeling since your last check-in"
              placeholder="e.g. Felt unusually tired after walking to the mailbox. Had a stressful call. Noticed some ankle swelling..."
              value={additionalNotes}
              onChange={setAdditionalNotes}
              rows={5}
            />
          </div>

          {/* Pre-submit summary */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400 mb-3">
              Check-in summary
            </h3>
            <div className="grid grid-cols-2 gap-2 text-base">
              {[
                { label: "Energy", val: `${energy}/10` },
                { label: "Sleep", val: `${sleep}h` },
                { label: "Stress", val: `${stress}/10` },
                { label: "Mood", val: `${mood}/10` },
                ...(systolic && diastolic ? [{ label: "BP", val: `${systolic}/${diastolic}` }] : []),
                ...(weight ? [{ label: "Weight", val: `${weight} lbs` }] : []),
                ...(sodium ? [{ label: "Sodium", val: sodium }] : []),
                { label: "Medications", val: adherenceSummary },
              ].map(({ label, val }) => (
                <div
                  key={label}
                  className="flex items-center justify-between bg-gray-50 rounded-lg px-4 py-3"
                >
                  <span className="text-gray-500">{label}</span>
                  <span className="font-semibold text-gray-900 capitalize">{val}</span>
                </div>
              ))}
            </div>
            {selectedSymptoms.size > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Array.from(selectedSymptoms).map((s) => (
                  <span
                    key={s}
                    className="rounded-full bg-rose-50 px-2.5 py-0.5 text-sm text-rose-600"
                  >
                    {s}
                  </span>
                ))}
              </div>
            ) : (
              <div className="mt-2">
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm text-emerald-600">
                  No symptoms
                </span>
              </div>
            )}
            {/* PRO answers summary */}
            {!skippedDailyFunction && proAnswers.size > 0 && (
              <p className="mt-2 text-sm text-gray-400">
                {proAnswers.size} daily function question{proAnswers.size !== 1 ? "s" : ""} answered
              </p>
            )}
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-base text-red-600">{error}</p>
          )}
        </div>
      )}

      {/* ── Navigation ── */}
      <div className="mt-6 flex gap-3">
        {step > 1 && (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            disabled={isPending}
            className="flex-1 rounded-xl border border-gray-200 px-4 py-3.5 text-lg font-medium text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            Back
          </button>
        )}
        {step < TOTAL_STEPS ? (
          <button
            type="button"
            onClick={() => setStep((s) => s + 1)}
            disabled={step === 2 && !proStepComplete}
            className="flex-1 rounded-xl bg-rose-500 px-4 py-3.5 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Continue →
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isPending}
            className="flex-1 rounded-xl bg-rose-500 px-4 py-3.5 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending
              ? existingId
                ? "Updating…"
                : "Saving…"
              : existingId
              ? "Update check-in"
              : "Save check-in"}
          </button>
        )}
      </div>
    </div>
  );
}
