"use client";

// EditDisplayName — inline editable name field for the provider profile.

import { useState } from "react";
import { saveDisplayName } from "./actions";

export default function EditDisplayName({ name }: { name: string }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await saveDisplayName(new FormData(e.currentTarget));
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2">
      <input
        name="full_name"
        type="text"
        defaultValue={name}
        required
        className="flex-1 rounded-lg border border-gray-200 px-4 py-1.5 text-base text-gray-800 focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-400"
      />
      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-rose-600 px-4 py-3 text-base font-medium text-white hover:bg-rose-700 disabled:opacity-50 transition-colors"
      >
        {saving ? "Saving…" : "Save"}
      </button>
      {saved && <span className="text-sm text-green-600">Saved</span>}
    </form>
  );
}
