"use client";

// ProviderNotes — private notes a provider can write about a patient.
// Only visible to this provider — never shown to the patient.

import { useState, useTransition } from "react";
import { saveProviderNote } from "./actions";

export default function ProviderNotes({
  patientUserId,
  initialNote,
}: {
  patientUserId: string;
  initialNote: string;
}) {
  const [note, setNote] = useState(initialNote);
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const result = await saveProviderNote(patientUserId, note);
      if (result?.error) {
        setError(result.error);
      } else {
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      }
    });
  }

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-lg font-semibold text-gray-700">Private notes</h3>
        <p className="text-sm text-gray-400 mt-0.5">
          Only you can see these notes — they are never shared with the patient.
        </p>
      </div>
      <textarea
        rows={4}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Add clinical notes, reminders, or observations about this patient…"
        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-base text-gray-900 resize-none focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex items-center gap-3">
        <button
          onClick={handleSave}
          disabled={isPending}
          className="rounded-xl bg-rose-500 px-4 py-3 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50"
        >
          {isPending ? "Saving…" : "Save notes"}
        </button>
        {saved && (
          <span className="text-base text-emerald-600">Saved.</span>
        )}
      </div>
    </div>
  );
}
