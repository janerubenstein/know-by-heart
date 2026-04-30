"use client";

// EntriesList — renders each check-in as an expandable card.
// Shows date, key vitals, and a symptom preview when collapsed.
// Clicking a card reveals all recorded details.

import { useState } from "react";
import type { CheckIn } from "@/lib/types";
import DeleteEntryButton from "./DeleteEntryButton";

// Small colored badge for a labeled numeric value
function Badge({
  label,
  value,
  max = 10,
  invert = false,
}: {
  label: string;
  value: number | null;
  max?: number;
  invert?: boolean;
}) {
  if (value == null) return null;
  const pct = value / max;
  const isGood = invert ? pct < 0.4 : pct > 0.6;
  const isMid = pct >= 0.35 && pct <= 0.65;
  const color = isGood
    ? "bg-emerald-50 text-emerald-700"
    : isMid
    ? "bg-amber-50 text-amber-700"
    : invert
    ? "bg-emerald-50 text-emerald-700"
    : "bg-rose-50 text-rose-600";

  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-base font-medium ${color}`}>
      {label}: {value}
    </span>
  );
}

// Adherence pill
function AdherenceBadge({ value }: { value: string | null }) {
  if (!value) return null;
  const styles: Record<string, string> = {
    yes:     "bg-emerald-50 text-emerald-700",
    partial: "bg-amber-50 text-amber-700",
    no:      "bg-rose-50 text-rose-600",
  };
  const labels: Record<string, string> = {
    yes: "Meds: taken",
    partial: "Meds: partial",
    no: "Meds: missed",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-base font-medium ${styles[value] ?? "bg-gray-50 text-gray-500"}`}>
      {labels[value] ?? value}
    </span>
  );
}

// A single detail row in the expanded view
function DetailRow({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-base font-medium uppercase tracking-wide text-gray-400">{label}</dt>
      <dd className="mt-0.5 text-lg text-gray-700 whitespace-pre-wrap">{value}</dd>
    </div>
  );
}

// Individual entry card
function EntryCard({ entry }: { entry: CheckIn }) {
  const [expanded, setExpanded] = useState(false);

  const date = new Date(entry.created_at);
  const dateStr = date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeStr = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });

  // Symptom tags are comma-separated; show as chips
  const symptomTags = entry.symptoms
    ? entry.symptoms.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
      {/* Collapsed header */}
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full text-left px-6 py-4 flex items-start justify-between gap-4 hover:bg-gray-50 transition-colors"
      >
        <div className="space-y-2 flex-1 min-w-0">
          <div>
            <p className="text-lg font-medium text-gray-900">{dateStr}</p>
            <p className="text-sm text-gray-400">{timeStr}</p>
          </div>

          {/* Vital badges */}
          <div className="flex flex-wrap gap-1.5">
            <Badge label="Energy" value={entry.energy_level} />
            <Badge label="Stress" value={entry.stress_level} invert />
            <Badge label="Mood" value={entry.mood} />
            {entry.sleep_hours != null && (
              <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-base font-medium text-blue-700">
                Sleep: {entry.sleep_hours}h
              </span>
            )}
            <AdherenceBadge value={entry.medication_adherence} />
          </div>

          {/* Symptom chips preview */}
          {symptomTags.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {symptomTags.map((s) => (
                <span key={s} className="rounded-full bg-rose-50 px-2 py-0.5 text-sm text-rose-600">
                  {s}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400 italic">No symptoms noted</p>
          )}
        </div>

        <span className="mt-1 flex-shrink-0 text-sm text-gray-300">
          {expanded ? "▲" : "▼"}
        </span>
      </button>

      {/* Expanded details */}
      {expanded && (
        <div className="border-t border-gray-100 px-6 py-4">
          <div className="mb-4 flex justify-end">
            <DeleteEntryButton checkInId={entry.id} />
          </div>
          <dl className="space-y-4">
            <DetailRow label="Medication notes" value={entry.medications} />
            <DetailRow label="Diet" value={entry.diet_notes} />
            <DetailRow label="Exercise & activity" value={entry.exercise} />
            <DetailRow label="Additional notes" value={entry.additional_notes} />
          </dl>

          {!entry.medications &&
            !entry.diet_notes &&
            !entry.exercise &&
            !entry.additional_notes && (
              <p className="text-base text-gray-400 italic">No additional details recorded.</p>
            )}
        </div>
      )}
    </div>
  );
}

export default function EntriesList({ entries }: { entries: CheckIn[] }) {
  return (
    <div className="space-y-3">
      {entries.map((entry) => (
        <EntryCard key={entry.id} entry={entry} />
      ))}
    </div>
  );
}
