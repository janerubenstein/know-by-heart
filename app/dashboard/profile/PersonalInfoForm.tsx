"use client";

// PersonalInfoForm — editable personal info fields on the patient profile page.

import { useState } from "react";
import { savePersonalInfo } from "./actions";
import type { UserProfile } from "@/lib/types";

const BIOLOGICAL_SEX_OPTIONS = [
  { value: "", label: "Prefer not to say" },
  { value: "Male", label: "Male" },
  { value: "Female", label: "Female" },
  { value: "Intersex", label: "Intersex" },
];

// Shared label style — matches the check-in form and other tabs
const labelClass = "block text-lg font-medium text-gray-700 mb-1";

type Props = {
  profile: UserProfile;
};

export default function PersonalInfoForm({ profile }: Props) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Decompose stored height_inches into feet + inches for display
  const storedInches = profile.height_inches ?? null;
  const defaultFt = storedInches !== null ? Math.floor(storedInches / 12).toString() : "";
  const defaultIn = storedInches !== null ? (storedInches % 12).toString() : "";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await savePersonalInfo(new FormData(e.currentTarget));
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">

      {/* Name */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>First name</label>
          <input
            name="first_name"
            type="text"
            defaultValue={profile.first_name ?? ""}
            placeholder="e.g. Jane"
            className="w-full rounded-lg border border-gray-200 px-4 py-3 text-lg focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
          />
        </div>
        <div>
          <label className={labelClass}>Last name</label>
          <input
            name="last_name"
            type="text"
            defaultValue={profile.last_name ?? ""}
            placeholder="e.g. Smith"
            className="w-full rounded-lg border border-gray-200 px-4 py-3 text-lg focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
          />
        </div>
      </div>

      {/* Date of birth */}
      <div>
        <label className={labelClass}>Date of birth</label>
        <input
          name="date_of_birth"
          type="date"
          defaultValue={profile.date_of_birth ?? ""}
          className="w-full rounded-lg border border-gray-200 px-4 py-3 text-lg focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
        />
      </div>

      {/* Phone */}
      <div>
        <label className={labelClass}>Phone number</label>
        <input
          name="phone_number"
          type="tel"
          defaultValue={profile.phone_number ?? ""}
          placeholder="e.g. (555) 000-0000"
          className="w-full rounded-lg border border-gray-200 px-4 py-3 text-lg focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
        />
      </div>

      {/* Emergency contact */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Emergency contact name</label>
          <input
            name="emergency_contact_name"
            type="text"
            defaultValue={profile.emergency_contact_name ?? ""}
            placeholder="e.g. John Doe"
            className="w-full rounded-lg border border-gray-200 px-4 py-3 text-lg focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
          />
        </div>
        <div>
          <label className={labelClass}>Emergency contact phone</label>
          <input
            name="emergency_contact_phone"
            type="tel"
            defaultValue={profile.emergency_contact_phone ?? ""}
            placeholder="e.g. (555) 000-0000"
            className="w-full rounded-lg border border-gray-200 px-4 py-3 text-lg focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
          />
        </div>
      </div>

      {/* Height */}
      <div>
        <label className={labelClass}>Height</label>
        <div className="flex items-center gap-2">
          <input
            name="height_ft"
            type="number"
            min={0}
            max={9}
            defaultValue={defaultFt}
            placeholder="5"
            className="w-16 rounded-lg border border-gray-200 px-4 py-3 text-lg focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
          />
          <span className="text-base text-gray-500">ft</span>
          <input
            name="height_in"
            type="number"
            min={0}
            max={11}
            defaultValue={defaultIn}
            placeholder="4"
            className="w-16 rounded-lg border border-gray-200 px-4 py-3 text-lg focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
          />
          <span className="text-base text-gray-500">in</span>
        </div>
      </div>

      {/* Biological sex */}
      <div>
        <label className={labelClass}>Biological sex</label>
        <select
          name="biological_sex"
          defaultValue={profile.biological_sex ?? ""}
          className="w-full rounded-lg border border-gray-200 px-4 py-3 text-lg focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
        >
          {BIOLOGICAL_SEX_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <p className="mt-1 text-sm text-gray-400">Used by your AI clinical report for clinical context.</p>
      </div>

      {/* Save button */}
      <div className="flex items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-rose-600 px-4 py-3 text-lg font-medium text-white hover:bg-rose-700 disabled:opacity-50 transition-colors"
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
        {saved && <span className="text-base text-green-600">Saved</span>}
      </div>
    </form>
  );
}
