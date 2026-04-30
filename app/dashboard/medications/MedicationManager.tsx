"use client";

// MedicationManager — view, add, edit, and discontinue medications.
// All mutations go through server actions which revalidate this page.

import { useState, useTransition } from "react";
import {
  addMedication,
  updateMedication,
  discontinueMedication,
  reactivateMedication,
} from "./actions";
import { MEDICATION_FREQUENCIES, type MedicationEntry } from "@/lib/types";

// ─── Inline field ─────────────────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="block text-base font-medium text-gray-500">{label}</label>
      {children}
    </div>
  );
}

const inputClass = "w-full rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-100";
const selectClass = `${inputClass} bg-white`;

// ─── Active medication card ───────────────────────────────────────────────────

function ActiveMedCard({ med, onSaved }: { med: MedicationEntry; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [dose, setDose] = useState(med.dose);
  const [frequency, setFrequency] = useState(med.frequency);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSave() {
    startTransition(async () => {
      const result = await updateMedication(med.name, { dose, frequency });
      if (result?.error) { setError(result.error); return; }
      setEditing(false);
      onSaved();
    });
  }

  function handleDiscontinue() {
    if (!confirm(`Mark ${med.name} as discontinued?`)) return;
    startTransition(async () => {
      const result = await discontinueMedication(med.name);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      {!editing ? (
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold text-gray-900">{med.name}</p>
            <p className="text-base text-gray-500 mt-0.5">
              {med.dose || <span className="italic text-gray-400">no dose recorded</span>}
              {med.frequency ? ` · ${med.frequency}` : ""}
            </p>
            <p className="text-sm text-gray-400 mt-1">
              Added {new Date(med.added_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setEditing(true)}
              className="rounded-lg border border-gray-200 px-4 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
              Edit
            </button>
            <button onClick={handleDiscontinue} disabled={isPending}
              className="rounded-lg border border-gray-200 px-4 py-1.5 text-sm font-medium text-gray-400 hover:border-rose-200 hover:text-rose-500 transition-colors disabled:opacity-50">
              Discontinue
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-base font-semibold text-gray-900">{med.name}</p>
          <div className="flex gap-3">
            <Field label="Dose">
              <input type="text" value={dose} onChange={(e) => setDose(e.target.value)}
                placeholder="e.g. 80mg" className={inputClass} />
            </Field>
            <Field label="Frequency">
              <select value={frequency} onChange={(e) => setFrequency(e.target.value)} className={selectClass}>
                {MEDICATION_FREQUENCIES.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </Field>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button onClick={handleSave} disabled={isPending}
              className="flex-1 rounded-lg bg-rose-500 py-3 text-lg font-medium text-white hover:bg-rose-600 disabled:opacity-50">
              {isPending ? "Saving…" : "Save changes"}
            </button>
            <button onClick={() => { setEditing(false); setDose(med.dose); setFrequency(med.frequency); }}
              className="flex-1 rounded-lg border border-gray-200 py-3 text-lg text-gray-600 hover:bg-gray-50">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Discontinued card ────────────────────────────────────────────────────────

function DiscontinuedCard({ med }: { med: MedicationEntry }) {
  const [isPending, startTransition] = useTransition();

  function handleReactivate() {
    startTransition(async () => { await reactivateMedication(med.name); });
  }

  return (
    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4 opacity-70">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-base font-medium text-gray-500 line-through">{med.name}</p>
          <p className="text-sm text-gray-400 mt-0.5">
            {med.dose}{med.frequency ? ` · ${med.frequency}` : ""}
          </p>
          {med.discontinued_date && (
            <p className="text-sm text-gray-400 mt-1">
              Discontinued {new Date(med.discontinued_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </p>
          )}
        </div>
        <button onClick={handleReactivate} disabled={isPending}
          className="rounded-lg border border-gray-200 px-4 py-1.5 text-sm text-gray-500 hover:bg-white transition-colors disabled:opacity-50 shrink-0">
          {isPending ? "…" : "Reactivate"}
        </button>
      </div>
    </div>
  );
}

// ─── Add new medication form ──────────────────────────────────────────────────

function AddMedForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [frequency, setFrequency] = useState<string>("Once daily");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSave() {
    if (!name.trim()) { setError("Please enter a medication name."); return; }
    setError(null);
    startTransition(async () => {
      const result = await addMedication({ name: name.trim(), dose: dose.trim(), frequency });
      if (result?.error) { setError(result.error); return; }
      onDone();
    });
  }

  return (
    <div className="rounded-2xl border-2 border-rose-200 bg-rose-50 p-5 space-y-4">
      <p className="text-base font-semibold text-rose-800">New medication</p>
      <Field label="Medication name">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Atorvastatin (Lipitor)"
          className={inputClass} />
      </Field>
      <div className="flex gap-3">
        <Field label="Dose">
          <input type="text" value={dose} onChange={(e) => setDose(e.target.value)}
            placeholder="e.g. 80mg" className={inputClass} />
        </Field>
        <Field label="Frequency">
          <select value={frequency} onChange={(e) => setFrequency(e.target.value)} className={selectClass}>
            {MEDICATION_FREQUENCIES.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </Field>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button onClick={handleSave} disabled={isPending}
          className="flex-1 rounded-lg bg-rose-500 py-3 text-lg font-medium text-white hover:bg-rose-600 disabled:opacity-50">
          {isPending ? "Adding…" : "Add medication"}
        </button>
        <button onClick={onDone}
          className="flex-1 rounded-lg border border-gray-200 py-3 text-lg text-gray-600 hover:bg-white">
          Cancel
        </button>
      </div>
    </div>
  );
}

// ─── Main manager ─────────────────────────────────────────────────────────────

export default function MedicationManager({ medications }: { medications: MedicationEntry[] }) {
  const [showAddForm, setShowAddForm] = useState(false);

  const active = medications.filter((m) => m.active);
  const discontinued = medications.filter((m) => !m.active);

  return (
    <div className="space-y-6">
      {/* Active medications */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-700">
            Active medications
            {active.length > 0 && (
              <span className="ml-2 text-sm font-normal text-gray-400">({active.length})</span>
            )}
          </h2>
          {!showAddForm && (
            <button onClick={() => setShowAddForm(true)}
              className="rounded-lg bg-rose-500 px-4 py-1.5 text-sm font-medium text-white hover:bg-rose-600 transition-colors">
              + Add medication
            </button>
          )}
        </div>

        {showAddForm && <AddMedForm onDone={() => setShowAddForm(false)} />}

        {active.length === 0 && !showAddForm ? (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
            <p className="text-base text-gray-400">No active medications recorded.</p>
            <button onClick={() => setShowAddForm(true)}
              className="mt-3 text-base text-rose-600 hover:underline">
              Add your first medication
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {active.map((med) => (
              <ActiveMedCard key={med.name} med={med} onSaved={() => {}} />
            ))}
          </div>
        )}
      </div>

      {/* Discontinued medications */}
      {discontinued.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-gray-500">
            Discontinued
            <span className="ml-2 text-sm font-normal text-gray-400">({discontinued.length})</span>
          </h2>
          <p className="text-sm text-gray-400">
            Discontinued medications are hidden from daily check-ins but remain in your history and reports.
          </p>
          {discontinued.map((med) => (
            <DiscontinuedCard key={med.name} med={med} />
          ))}
        </div>
      )}
    </div>
  );
}
