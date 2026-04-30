"use client";

// OnboardingForm — 5-step flow: name → condition → medications → pacemaker → activity baseline.

import { useState, useTransition } from "react";
import { saveProfile } from "./actions";
import {
  CONDITIONS,
  MEDICATION_FREQUENCIES,
  getMedicationsForCondition,
  type MedicationEntry,
  type ActivityBaselineInput,
} from "@/lib/types";
import { LIMITATION_SCALE_NO_SKIP, type ResponseOption } from "@/lib/pro/itemBank";

const TOTAL_STEPS = 5;

function StepDots({ step }: { step: number }) {
  return (
    <div className="flex items-center justify-center gap-2 mb-6">
      {Array.from({ length: TOTAL_STEPS }, (_, i) => (
        <div key={i} className={`rounded-full transition-all ${
          i + 1 === step ? "w-6 h-2 bg-rose-500"
          : i + 1 < step ? "w-2 h-2 bg-rose-300"
          : "w-2 h-2 bg-gray-200"
        }`} />
      ))}
    </div>
  );
}

// Draft state while filling in dose/frequency before saving
type MedDraft = { dose: string; frequency: string };

// ─── Expandable medication card ───────────────────────────────────────────────

function MedCard({
  name,
  draft,
  onAdd,
  onUpdate,
  onRemove,
}: {
  name: string;
  draft: MedDraft | undefined;
  onAdd: () => void;
  onUpdate: (field: "dose" | "frequency", value: string) => void;
  onRemove: () => void;
}) {
  const isSelected = draft !== undefined;

  return (
    <div className={`rounded-xl border-2 transition-all ${
      isSelected ? "border-rose-300 bg-rose-50" : "border-gray-200 bg-white"
    }`}>
      {/* Header row */}
      <button
        type="button"
        onClick={isSelected ? onRemove : onAdd}
        className="w-full flex items-center justify-between px-4 py-3 text-left"
      >
        <span className={`text-base font-medium ${isSelected ? "text-rose-800" : "text-gray-700"}`}>
          {name}
        </span>
        {isSelected ? (
          <span className="text-sm text-rose-500 font-medium">✓ Added — tap to remove</span>
        ) : (
          <span className="text-sm text-gray-400">+ Add</span>
        )}
      </button>

      {/* Expanded dose + frequency fields */}
      {isSelected && (
        <div className="px-4 pb-4 flex gap-3 border-t border-rose-100 pt-3">
          <div className="flex-1 space-y-1">
            <label className="block text-sm text-gray-500">Dose</label>
            <input
              type="text"
              value={draft.dose}
              onChange={(e) => onUpdate("dose", e.target.value)}
              placeholder="e.g. 80mg, 10mg daily"
              className="w-full rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-100"
            />
          </div>
          <div className="flex-1 space-y-1">
            <label className="block text-sm text-gray-500">Frequency</label>
            <select
              value={draft.frequency}
              onChange={(e) => onUpdate("frequency", e.target.value)}
              className="w-full rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-100 bg-white"
            >
              {MEDICATION_FREQUENCIES.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Activity scale selector row (used in baseline step) ─────────────────────

function ActivityScaleRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ResponseOption[];
  value: number | null | undefined;
  onChange: (v: number | null) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-base text-gray-700">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.label}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`rounded-lg border px-4 py-1.5 text-sm font-medium transition-all ${
                selected
                  ? "border-rose-400 bg-rose-50 text-rose-700"
                  : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main form ────────────────────────────────────────────────────────────────

export default function OnboardingForm() {
  const [step, setStep] = useState(1);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");

  const [condition, setCondition] = useState("");
  // Map of medName → draft (dose + frequency)
  const [selectedMeds, setSelectedMeds] = useState<Map<string, MedDraft>>(new Map());
  // Custom medication add form
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customDose, setCustomDose] = useState("");
  const [customFreq, setCustomFreq] = useState<string>("Once daily");

  const [hasPacemaker, setHasPacemaker] = useState<boolean | null>(null);

  // ── Baseline step (step 5) state ─────────────────────────────────────────────
  const [baselineMostActive, setBaselineMostActive] = useState("");
  // Each activity key holds number (selected) or undefined (not yet picked)
  const [baselineWalk,      setBaselineWalk]      = useState<number | null | undefined>(undefined);
  const [baselineClimb,     setBaselineClimb]     = useState<number | null | undefined>(undefined);
  const [baselineCarry,     setBaselineCarry]     = useState<number | null | undefined>(undefined);
  const [baselineHousework, setBaselineHousework] = useState<number | null | undefined>(undefined);
  const [baselineNotes, setBaselineNotes] = useState("");

  // All four activity items must have a value selected before finishing
  const baselineComplete =
    baselineWalk      !== undefined &&
    baselineClimb     !== undefined &&
    baselineCarry     !== undefined &&
    baselineHousework !== undefined;

  const medicationList = condition ? getMedicationsForCondition(condition) : [];

  function addMed(name: string) {
    setSelectedMeds((prev) => {
      const next = new Map(prev);
      next.set(name, { dose: "", frequency: "Once daily" });
      return next;
    });
  }

  function removeMed(name: string) {
    setSelectedMeds((prev) => { const next = new Map(prev); next.delete(name); return next; });
  }

  function updateMedDraft(name: string, field: "dose" | "frequency", value: string) {
    setSelectedMeds((prev) => {
      const next = new Map(prev);
      const existing = next.get(name);
      if (existing) next.set(name, { ...existing, [field]: value });
      return next;
    });
  }

  function addCustomMed() {
    if (!customName.trim()) return;
    const name = customName.trim();
    setSelectedMeds((prev) => {
      const next = new Map(prev);
      next.set(name, { dose: customDose.trim(), frequency: customFreq });
      return next;
    });
    setCustomName(""); setCustomDose(""); setCustomFreq("Once daily");
    setShowCustom(false);
  }

  function buildMedicationsList(): MedicationEntry[] {
    const today = new Date().toISOString().split("T")[0];
    return Array.from(selectedMeds.entries()).map(([name, draft]) => ({
      name,
      dose: draft.dose,
      frequency: draft.frequency,
      active: true,
      added_date: today,
      discontinued_date: null,
    }));
  }

  function handleFinish() {
    if (!baselineComplete) { setError("Please answer all four activity questions."); return; }
    setError(null);

    const baseline: ActivityBaselineInput = {
      baseline_period: "one_year_ago",
      most_active_description: baselineMostActive.trim(),
      could_walk_one_block:   baselineWalk      ?? null,
      could_climb_one_flight: baselineClimb     ?? null,
      could_carry_groceries:  baselineCarry     ?? null,
      could_do_housework:     baselineHousework ?? null,
      notes: baselineNotes.trim(),
    };

    startTransition(async () => {
      const result = await saveProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        condition,
        medications: buildMedicationsList(),
        has_pacemaker: hasPacemaker ?? false,
        baseline,
      });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-6">
      <StepDots step={step} />

      {/* ── Step 1: Name ── */}
      {step === 1 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">What&apos;s your name?</h2>
            <p className="text-base text-gray-400 mt-0.5">Your provider will see this name when viewing your profile.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-base font-medium text-gray-500 mb-1">First name</label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="e.g. Jane"
                className="w-full rounded-lg border border-gray-200 px-4 py-3 text-lg text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-100"
              />
            </div>
            <div>
              <label className="block text-base font-medium text-gray-500 mb-1">Last name</label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="e.g. Smith"
                className="w-full rounded-lg border border-gray-200 px-4 py-3 text-lg text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-100"
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Step 2: Condition ── */}
      {step === 2 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">What is your primary heart condition?</h2>
            <p className="text-base text-gray-400 mt-0.5">Select the one that best describes your diagnosis.</p>
          </div>
          <div className="space-y-2">
            {CONDITIONS.map((c) => (
              <button key={c} type="button" onClick={() => setCondition(c)}
                className={`w-full text-left rounded-xl border-2 px-4 py-3 text-lg transition-all ${
                  condition === c
                    ? "border-rose-400 bg-rose-50 text-rose-800 font-medium"
                    : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                }`}
              >
                {condition === c && <span className="mr-2">✓</span>}{c}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Step 3: Medications ── */}
      {step === 3 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Which medications do you take?</h2>
            <p className="text-base text-gray-400 mt-0.5">
              Tap a medication to add it, then fill in your dose and how often you take it.
            </p>
          </div>

          <div className="space-y-2">
            {medicationList.map((name) => (
              <MedCard
                key={name} name={name}
                draft={selectedMeds.get(name)}
                onAdd={() => addMed(name)}
                onUpdate={(field, val) => updateMedDraft(name, field, val)}
                onRemove={() => removeMed(name)}
              />
            ))}
          </div>

          {/* Custom medication */}
          {!showCustom ? (
            <button type="button" onClick={() => setShowCustom(true)}
              className="w-full rounded-xl border-2 border-dashed border-gray-200 py-3 text-base text-gray-500 hover:border-gray-300 hover:text-gray-700 transition-all"
            >
              + Add a medication not on this list
            </button>
          ) : (
            <div className="rounded-xl border-2 border-violet-200 bg-violet-50 p-4 space-y-3">
              <p className="text-base font-medium text-violet-800">Custom medication</p>
              <input type="text" value={customName} onChange={(e) => setCustomName(e.target.value)}
                placeholder="Medication name"
                className="w-full rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none bg-white"
              />
              <div className="flex gap-3">
                <input type="text" value={customDose} onChange={(e) => setCustomDose(e.target.value)}
                  placeholder="Dose (e.g. 10mg)"
                  className="flex-1 rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none bg-white"
                />
                <select value={customFreq} onChange={(e) => setCustomFreq(e.target.value)}
                  className="flex-1 rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-900 bg-white focus:border-rose-400 focus:outline-none"
                >
                  {MEDICATION_FREQUENCIES.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={addCustomMed}
                  className="flex-1 rounded-lg bg-rose-500 py-3 text-lg font-medium text-white hover:bg-rose-600"
                >Add</button>
                <button type="button" onClick={() => setShowCustom(false)}
                  className="flex-1 rounded-lg border border-gray-200 py-3 text-lg text-gray-600 hover:bg-gray-50"
                >Cancel</button>
              </div>
            </div>
          )}

          {selectedMeds.size === 0 && (
            <p className="text-base text-amber-600 bg-amber-50 rounded-xl px-4 py-3">
              No medications added yet — that&apos;s fine if this doesn&apos;t apply to you.
            </p>
          )}
        </div>
      )}

      {/* ── Step 4: Pacemaker ── */}
      {step === 4 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Do you have a pacemaker or ICD?</h2>
            <p className="text-base text-gray-400 mt-0.5">An implantable cardioverter-defibrillator counts here too.</p>
          </div>

          <div className="flex gap-3">
            {[{ v: true, label: "Yes", icon: "✓" }, { v: false, label: "No", icon: "✕" }].map(({ v, label, icon }) => (
              <button key={label} type="button" onClick={() => setHasPacemaker(v)}
                className={`flex-1 rounded-xl border-2 p-4 text-center transition-all ${
                  hasPacemaker === v ? "border-rose-400 bg-rose-50" : "border-gray-200 bg-white hover:border-gray-300"
                }`}
              >
                <div className={`text-base mb-1 ${hasPacemaker === v ? "text-rose-500" : "text-gray-300"}`}>{icon}</div>
                <div className={`text-base font-semibold ${hasPacemaker === v ? "text-rose-700" : "text-gray-700"}`}>{label}</div>
              </button>
            ))}
          </div>

          {/* Summary */}
          <div className="rounded-xl bg-gray-50 p-4 space-y-2 text-base">
            <p className="text-sm font-semibold uppercase tracking-wide text-gray-400 mb-2">Your profile</p>
            {(firstName || lastName) && (
              <p className="text-gray-700"><span className="text-gray-400">Name: </span>{[firstName, lastName].filter(Boolean).join(" ")}</p>
            )}
            <p className="text-gray-700"><span className="text-gray-400">Condition: </span>{condition}</p>
            {selectedMeds.size > 0 ? (
              <div>
                <p className="text-gray-400 mb-1.5">Medications ({selectedMeds.size}):</p>
                <div className="space-y-1">
                  {Array.from(selectedMeds.entries()).map(([name, draft]) => (
                    <p key={name} className="text-gray-700">
                      • {name}{draft.dose ? ` — ${draft.dose}` : ""}{draft.frequency ? `, ${draft.frequency.toLowerCase()}` : ""}
                    </p>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-gray-700"><span className="text-gray-400">Medications: </span>None listed</p>
            )}
          </div>

          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-base text-red-600">{error}</p>}
        </div>
      )}

      {/* ── Step 5: Activity Baseline ── */}
      {step === 5 && (
        <div className="space-y-5">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Your activity baseline</h2>
            <p className="text-base text-gray-400 mt-0.5">
              These questions help us understand what was normal for you before your heart condition affected you.
              Your answers become a reference point so we can track changes over time.
            </p>
          </div>

          {/* Q1 — Most active period description */}
          <div className="space-y-1.5">
            <label className="block text-base font-medium text-gray-700">
              About a year ago, how would you describe your activity level? <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <textarea
              value={baselineMostActive}
              onChange={(e) => setBaselineMostActive(e.target.value)}
              rows={2}
              placeholder="e.g. I walked 30 min most days, occasionally swam or gardened."
              className="w-full rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-100 resize-none"
            />
          </div>

          {/* Q2 — Four activity limitation items */}
          <div className="space-y-1">
            <p className="text-base font-medium text-gray-700">
              About a year ago, how limited were you in these activities?
            </p>
            <p className="text-sm text-gray-400 mb-3">Select one answer for each activity.</p>
            <div className="space-y-4">
              <ActivityScaleRow
                label="Walking one block on flat ground"
                options={LIMITATION_SCALE_NO_SKIP}
                value={baselineWalk}
                onChange={setBaselineWalk}
              />
              <ActivityScaleRow
                label="Climbing one flight of stairs"
                options={LIMITATION_SCALE_NO_SKIP}
                value={baselineClimb}
                onChange={setBaselineClimb}
              />
              <ActivityScaleRow
                label="Carrying groceries"
                options={LIMITATION_SCALE_NO_SKIP}
                value={baselineCarry}
                onChange={setBaselineCarry}
              />
              <ActivityScaleRow
                label="Doing housework (vacuuming, light cleaning)"
                options={LIMITATION_SCALE_NO_SKIP}
                value={baselineHousework}
                onChange={setBaselineHousework}
              />
            </div>
          </div>

          {/* Q3 — Additional notes */}
          <div className="space-y-1.5">
            <label className="block text-base font-medium text-gray-700">
              Anything else to note about that time? <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <textarea
              value={baselineNotes}
              onChange={(e) => setBaselineNotes(e.target.value)}
              rows={2}
              placeholder="e.g. I had just started cardiac rehab, or I was limited by knee pain."
              className="w-full rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-100 resize-none"
            />
          </div>

          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-base text-red-600">{error}</p>}
        </div>
      )}

      {/* ── Navigation ── */}
      <div className="flex gap-3 pt-2">
        {step > 1 && (
          <button type="button" onClick={() => setStep((s) => s - 1)} disabled={isPending}
            className="flex-1 rounded-xl border border-gray-200 px-4 py-3.5 text-lg font-medium text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
          >Back</button>
        )}
        {step < TOTAL_STEPS ? (
          <button type="button"
            onClick={() => {
              if (step === 1 && !firstName.trim()) return;
              if (step === 2 && !condition) return;
              if (step === 4 && hasPacemaker === null) { setError("Please answer the pacemaker question."); return; }
              setError(null);
              setStep((s) => s + 1);
            }}
            disabled={
              (step === 1 && !firstName.trim()) ||
              (step === 2 && !condition) ||
              (step === 4 && hasPacemaker === null)
            }
            className="flex-1 rounded-xl bg-rose-500 px-4 py-3.5 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >Continue →</button>
        ) : (
          <button type="button" onClick={handleFinish} disabled={isPending || !baselineComplete}
            className="flex-1 rounded-xl bg-rose-500 px-4 py-3.5 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isPending ? "Saving…" : "Go to my dashboard →"}
          </button>
        )}
      </div>
    </div>
  );
}
