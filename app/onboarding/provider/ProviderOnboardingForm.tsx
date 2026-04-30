"use client";

// ProviderOnboardingForm — collects provider details and saves via server action.

import { useState, useTransition } from "react";
import { saveProviderProfile } from "./actions";
import { PROVIDER_SPECIALTIES, type ProviderSpecialty } from "@/lib/types";

const inputClass =
  "w-full rounded-xl border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100";
const labelClass = "block text-lg font-medium text-gray-700";
const optionalBadge = <span className="ml-1.5 text-sm font-normal text-gray-400">Optional</span>;

function Field({
  label,
  optional = false,
  hint,
  children,
}: {
  label: string;
  optional?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className={labelClass}>
        {label}
        {optional && optionalBadge}
      </label>
      {hint && <p className="text-sm text-gray-400">{hint}</p>}
      {children}
    </div>
  );
}

export default function ProviderOnboardingForm() {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [specialty, setSpecialty] = useState<ProviderSpecialty>("Cardiologist");
  const [practiceName, setPracticeName] = useState("");
  const [npiNumber, setNpiNumber] = useState("");

  function handleSave() {
    if (!fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await saveProviderProfile({
        full_name: fullName,
        specialty,
        practice_name: practiceName,
        npi_number: npiNumber,
      });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-8 shadow-sm space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">Set up your provider profile</h2>
        <p className="text-base text-gray-500 mt-1">
          This information helps patients identify you and is shown on their Care Team page.
        </p>
        <p className="text-sm text-gray-500 mt-2">
          NPI is required. New provider profiles are marked pending verification before full trust is displayed.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        <div className="sm:col-span-2">
          <Field label="Full name">
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Dr. Sarah Patel"
              className={inputClass}
            />
          </Field>
        </div>

        <Field label="Specialty">
          <select
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value as ProviderSpecialty)}
            className={`${inputClass} bg-white`}
          >
            {PROVIDER_SPECIALTIES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </Field>

        <Field label="Practice or hospital" optional>
          <input
            type="text"
            value={practiceName}
            onChange={(e) => setPracticeName(e.target.value)}
            placeholder="e.g. Riverside Cardiology"
            className={inputClass}
          />
        </Field>

        <div className="sm:col-span-2">
          <Field
            label="NPI number"
            hint="Your unique provider identifier issued by CMS."
          >
            <input
              type="text"
              value={npiNumber}
              onChange={(e) => setNpiNumber(e.target.value)}
              placeholder="10-digit NPI"
              inputMode="numeric"
              maxLength={10}
              className={inputClass}
            />
          </Field>
        </div>
      </div>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-base text-red-600">{error}</p>
      )}

      <button
        onClick={handleSave}
        disabled={isPending}
        className="w-full rounded-xl bg-rose-500 px-4 py-3.5 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isPending ? "Setting up your account…" : "Complete setup"}
      </button>
    </div>
  );
}
