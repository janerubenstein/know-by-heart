"use client";

// CalendarView — monthly calendar showing check-in entries per day.
// Used on the patient's /dashboard/entries page and the provider's
// /provider/patients/[patientId] page (readonly mode).
//
// Fetches its own data client-side so month navigation works without
// a full page reload. RLS ensures patients see only their own data
// and providers see only their connected patients' data.

import { useState, useEffect, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import type { CheckIn, WearableRow } from "@/lib/types";
import Link from "next/link";
import DeleteEntryButton from "@/app/dashboard/entries/DeleteEntryButton";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// Returns the local "YYYY-MM-DD" date string for a check-in timestamp
function toDateKey(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-CA");
}

// Heart icon used in day cells and the panel
function HeartIcon({ className = "w-3 h-3" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" />
    </svg>
  );
}

// Labeled vital badge — same color logic as EntriesList
function VitalChip({
  label,
  value,
  max = 10,
  invert = false,
}: {
  label: string;
  value: number | null | undefined;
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
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium ${color}`}>
      {label}: {value}
    </span>
  );
}

// A single labeled detail row in the slide panel
function PanelRow({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
        {label}
      </dt>
      <dd className="mt-0.5 text-base text-gray-700 whitespace-pre-wrap">{value}</dd>
    </div>
  );
}

// Wearable data section shown once at the bottom of the day panel.
// Only renders if at least one metric has a value for that date.
function WearableSection({ data }: { data: WearableRow }) {
  const isWhoop  = data.source === "whoop";
  const isGarmin = data.source === "garmin";

  const metrics = [
    { label: "Resting HR",  value: data.resting_heart_rate != null ? `${data.resting_heart_rate} bpm`  : null, color: "text-rose-600",    bg: "bg-rose-50"    },
    { label: "HRV",         value: data.hrv_ms             != null ? `${data.hrv_ms} ms`                : null, color: "text-purple-600",  bg: "bg-purple-50"  },
    { label: "SpO2",        value: data.oxygen_saturation  != null ? `${data.oxygen_saturation}%`       : null, color: "text-sky-600",     bg: "bg-sky-50"     },
    // Apple Health and Garmin (not Whoop)
    ...(!isWhoop ? [
      { label: "Steps",     value: data.step_count      != null ? data.step_count.toLocaleString()      : null, color: "text-emerald-600", bg: "bg-emerald-50" },
      { label: "Flights",   value: data.flights_climbed != null ? String(data.flights_climbed)           : null, color: "text-orange-500",  bg: "bg-orange-50"  },
    ] : []),
    { label: "Sleep",       value: data.sleep_hours        != null ? `${data.sleep_hours.toFixed(1)}h`  : null, color: "text-blue-600",    bg: "bg-blue-50"    },
    // Whoop and Garmin share resp. rate and skin temp
    ...(isWhoop || isGarmin ? [
      { label: "Resp. rate", value: data.respiratory_rate  != null ? `${data.respiratory_rate} rpm`     : null, color: "text-teal-600",   bg: "bg-teal-50"   },
      { label: "Skin temp",  value: data.skin_temp_celsius != null ? `${data.skin_temp_celsius}°C`      : null, color: "text-amber-600",  bg: "bg-amber-50"  },
    ] : []),
    // Whoop-only
    ...(isWhoop ? [
      { label: "Recovery",    value: data.recovery_score        != null ? `${data.recovery_score}%`      : null, color: "text-green-600",  bg: "bg-green-50"  },
      { label: "Strain",      value: data.strain_score          != null ? String(data.strain_score)       : null, color: "text-orange-500", bg: "bg-orange-50" },
      { label: "Sleep perf.", value: data.sleep_performance_pct != null ? `${data.sleep_performance_pct}%` : null, color: "text-blue-600", bg: "bg-blue-50"   },
    ] : []),
  ].filter((m) => m.value !== null);

  if (metrics.length === 0) return null;

  return (
    <div className="px-5 pb-5 pt-4 border-t border-gray-100">
      <div className="flex items-center gap-2 mb-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          Wearable Data
        </p>
        <span className="text-[10px] bg-gray-100 text-gray-500 rounded-full px-1.5 py-0.5 font-medium">
          {isWhoop ? "Whoop" : isGarmin ? "Garmin" : "Apple Health"}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {metrics.map(({ label, value, color, bg }) => (
          <div key={label} className={`rounded-xl ${bg} px-4 py-3 text-center min-w-[64px]`}>
            <p className={`text-base font-bold ${color}`}>{value}</p>
            <p className="text-[10px] text-gray-400 mt-0.5">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// All details for one check-in entry, shown inside the slide panel
function EntryDetail({
  entry,
  index,
  readonly,
}: {
  entry: CheckIn;
  index: number | null; // null when there's only one entry that day
  readonly: boolean;
}) {
  const time = new Date(entry.created_at).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });

  const symptomTags = entry.symptoms
    ? entry.symptoms.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  const medsTaken = Array.isArray(entry.medications_taken) ? entry.medications_taken : [];

  const adherenceLabel: Record<string, string> = {
    yes: "All medications taken",
    partial: "Some medications missed",
    no: "Medications missed",
  };
  const adherenceColor: Record<string, string> = {
    yes: "bg-emerald-50 text-emerald-700",
    partial: "bg-amber-50 text-amber-700",
    no: "bg-rose-50 text-rose-600",
  };

  return (
    <div className="p-5 space-y-4">
      {/* Index header when multiple entries exist for the day */}
      {index !== null && (
        <p className="text-sm font-semibold uppercase tracking-wider text-gray-400">
          Check-in #{index} · {time}
        </p>
      )}
      {!readonly && (
        <div className="flex justify-end">
          <DeleteEntryButton checkInId={entry.id} compact />
        </div>
      )}

      {/* Vitals row */}
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-2">
          Vitals
        </p>
        <div className="flex flex-wrap gap-1.5">
          <VitalChip label="Energy" value={entry.energy_level} />
          <VitalChip label="Stress" value={entry.stress_level} invert />
          <VitalChip label="Mood" value={entry.mood} />
          {entry.sleep_hours != null && (
            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-sm font-medium text-blue-700">
              Sleep: {entry.sleep_hours}h
            </span>
          )}
        </div>
      </div>

      {/* Blood pressure & weight */}
      {(entry.blood_pressure_systolic != null || entry.weight_lbs != null) && (
        <div className="flex gap-3">
          {entry.blood_pressure_systolic != null &&
            entry.blood_pressure_diastolic != null && (
              <div className="rounded-lg bg-gray-50 px-4 py-3 text-center">
                <div className="text-base font-semibold text-gray-800">
                  {entry.blood_pressure_systolic}/{entry.blood_pressure_diastolic}
                </div>
                <div className="text-[10px] text-gray-400 mt-0.5">mmHg</div>
              </div>
            )}
          {entry.weight_lbs != null && (
            <div className="rounded-lg bg-gray-50 px-4 py-3 text-center">
              <div className="text-base font-semibold text-gray-800">{entry.weight_lbs}</div>
              <div className="text-[10px] text-gray-400 mt-0.5">lbs</div>
            </div>
          )}
        </div>
      )}

      {/* Symptoms */}
      {symptomTags.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-2">
            Symptoms
          </p>
          <div className="flex flex-wrap gap-1.5">
            {symptomTags.map((s) => (
              <span
                key={s}
                className="rounded-full bg-rose-50 px-2.5 py-0.5 text-sm text-rose-600"
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Medication adherence */}
      {entry.medication_adherence && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
            Medications
          </p>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium ${
              adherenceColor[entry.medication_adherence] ?? "bg-gray-50 text-gray-500"
            }`}
          >
            {adherenceLabel[entry.medication_adherence] ?? entry.medication_adherence}
          </span>
          {medsTaken.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {medsTaken.map((med) => (
                <span
                  key={med}
                  className="rounded-full bg-gray-100 px-2 py-0.5 text-sm text-gray-600"
                >
                  {med}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sodium intake */}
      {entry.sodium_intake && (
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            Sodium intake
          </dt>
          <dd className="mt-0.5">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium ${
                entry.sodium_intake === "low"
                  ? "bg-emerald-50 text-emerald-700"
                  : entry.sodium_intake === "moderate"
                  ? "bg-amber-50 text-amber-700"
                  : "bg-rose-50 text-rose-600"
              }`}
            >
              {entry.sodium_intake.charAt(0).toUpperCase() + entry.sodium_intake.slice(1)} sodium
            </span>
          </dd>
        </div>
      )}

      {/* Text detail rows */}
      <dl className="space-y-3">
        <PanelRow label="Diet notes" value={entry.diet_notes} />
        <PanelRow label="Exercise & activity" value={entry.exercise} />
        <PanelRow label="Medication notes" value={entry.medications} />
        <PanelRow label="Additional notes" value={entry.additional_notes} />
      </dl>
    </div>
  );
}

// Slide-in panel showing a day's full details
function DayPanel({
  date,
  entries,
  wearableData,
  readonly,
  onClose,
}: {
  date: Date;
  entries: CheckIn[];
  wearableData: WearableRow | null;
  readonly: boolean;
  onClose: () => void;
}) {
  const dateStr = date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const todayKey = new Date().toLocaleDateString("en-CA");
  const isToday = date.toLocaleDateString("en-CA") === todayKey;
  const isFuture = date > new Date() && !isToday;
  const hasEntries = entries.length > 0;

  return (
    <>
      {/* Dim backdrop — clicking it closes the panel */}
      <div
        className="fixed inset-0 bg-black/20 z-40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-full max-w-sm bg-white shadow-2xl z-50 flex flex-col">
        {/* Panel header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-gray-100 shrink-0">
          <div>
            <p className="font-semibold text-gray-900 leading-snug">{dateStr}</p>
            {hasEntries && (
              <p className="text-sm text-gray-400 mt-0.5">
                {entries.length === 1 ? "1 check-in" : `${entries.length} check-ins`}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors shrink-0 ml-3"
            aria-label="Close panel"
          >
            <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>

        {/* Panel body */}
        <div className="flex-1 overflow-y-auto">
          {!hasEntries ? (
            /* Empty day state */
            <div className="flex flex-col items-center justify-center h-full p-8 text-center gap-4">
              <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
                <svg
                  className="w-5 h-5 text-gray-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                  />
                </svg>
              </div>
              <div className="space-y-1">
                <p className="text-base font-medium text-gray-700">No check-in for this day.</p>
                {readonly ? (
                  <p className="text-sm text-gray-400">
                    {isFuture
                      ? "Future date — no entry expected."
                      : "Patient did not log a check-in on this day."}
                  </p>
                ) : (
                  !isFuture && (
                    <p className="text-sm text-gray-400">
                      {isToday
                        ? "Log today's check-in to track your health."
                        : "You missed this day's check-in."}
                    </p>
                  )
                )}
              </div>
              {!readonly && !isFuture && (
                <Link
                  href={`/dashboard/checkin?date=${date.toLocaleDateString("en-CA")}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-3 text-base font-medium text-white hover:bg-rose-600 transition-colors"
                >
                  <HeartIcon className="w-3.5 h-3.5 text-white" />
                  {isToday ? "Log today's check-in" : "Log one now"}
                </Link>
              )}
            </div>
          ) : (
            /* Entry details — divided if multiple, wearable section at bottom */
            <div>
              <div className="divide-y divide-gray-100">
                {entries.map((entry, i) => (
                  <EntryDetail
                    key={entry.id}
                    entry={entry}
                    index={entries.length > 1 ? i + 1 : null}
                    readonly={readonly}
                  />
                ))}
              </div>
              {wearableData && <WearableSection data={wearableData} />}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export default function CalendarView({
  userId,
  readonly = false,
}: {
  userId: string;
  readonly?: boolean;
}) {
  // Stable "today" — computed once on mount, never recreated on re-renders.
  // Putting `new Date()` directly in the render body creates a new object
  // every render, which breaks referential equality checks.
  const today = useMemo(() => new Date(), []);
  const todayKey = today.toLocaleDateString("en-CA");

  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth()); // 0-indexed
  const [entries, setEntries] = useState<CheckIn[]>([]);
  const [wearableMap, setWearableMap] = useState<Record<string, WearableRow>>({});
  const [loading, setLoading] = useState(false);
  const [panelDate, setPanelDate] = useState<Date | null>(null);
  const [panelEntries, setPanelEntries] = useState<CheckIn[]>([]);
  const [panelWearable, setPanelWearable] = useState<WearableRow | null>(null);

  // Fetch check-ins for the visible month.
  // All deps are primitives (year, month, userId) so this effect only runs
  // when the displayed month actually changes — never on intermediate
  // re-renders caused by loading/entries state updates.
  // The cancelled flag prevents stale state updates if the component
  // unmounts or the month changes while a fetch is still in flight.
  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    const start = new Date(year, month, 1).toISOString();
    const end   = new Date(year, month + 1, 1).toISOString();
    // Date strings for the wearable_data.date column (plain "YYYY-MM-DD")
    const startDate = new Date(year, month, 1).toLocaleDateString("en-CA");
    const endDate   = new Date(year, month + 1, 1).toLocaleDateString("en-CA");

    const client = createClient();

    Promise.all([
      client
        .from("check_ins")
        .select("*")
        .eq("user_id", userId)
        .gte("created_at", start)
        .lt("created_at", end)
        .order("created_at", { ascending: true }),
      client
        .from("wearable_data_resolved")
        .select("*")
        .eq("user_id", userId)
        .gte("date", startDate)
        .lt("date", endDate),
    ]).then(([{ data: checkIns }, { data: wearable }]) => {
      if (!cancelled) {
        setEntries(checkIns ?? []);
        const map: Record<string, WearableRow> = {};
        for (const row of (wearable ?? []) as WearableRow[]) {
          map[row.date] = row;
        }
        setWearableMap(map);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [year, month, userId]);

  // Group entries by their local calendar date
  const entryMap: Record<string, CheckIn[]> = {};
  for (const entry of entries) {
    const key = toDateKey(entry.created_at);
    if (!entryMap[key]) entryMap[key] = [];
    entryMap[key].push(entry);
  }

  // Navigation
  function prevMonth() {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  }
  function nextMonth() {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  }

  // Build the cells array: leading nulls for offset, then day numbers
  const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array<null>(firstDayOfMonth).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  // Pad to a complete week
  while (cells.length % 7 !== 0) cells.push(null);

  function openDay(day: number, dayEntries: CheckIn[]) {
    const dateKey = new Date(year, month, day).toLocaleDateString("en-CA");
    setPanelDate(new Date(year, month, day));
    setPanelEntries(dayEntries);
    setPanelWearable(wearableMap[dateKey] ?? null);
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
      {/* Month navigation header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
        <button
          onClick={prevMonth}
          className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
          aria-label="Previous month"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="text-center">
          <p className="font-semibold text-gray-900">
            {MONTH_NAMES[month]} {year}
          </p>
          {loading && (
            <p className="text-sm text-gray-400 mt-0.5">Loading…</p>
          )}
          {!loading && (
            <p className="text-sm text-gray-400 mt-0.5">
              {Object.keys(entryMap).length === 0
                ? "No check-ins this month"
                : `${Object.keys(entryMap).length} day${Object.keys(entryMap).length === 1 ? "" : "s"} logged`}
            </p>
          )}
        </div>

        <button
          onClick={nextMonth}
          className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
          aria-label="Next month"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {/* Day-of-week column headers */}
      <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50">
        {DAY_LABELS.map((d) => (
          <div
            key={d}
            className="py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-gray-400"
          >
            {d}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-1 p-2">
        {cells.map((day, i) => {
          // Empty cell (day offset at start of month)
          if (day === null) {
            return <div key={`pad-${i}`} />;
          }

          const dateKey = new Date(year, month, day).toLocaleDateString("en-CA");
          const dayEntries = entryMap[dateKey] ?? [];
          const hasEntry = dayEntries.length > 0;
          const isToday = dateKey === todayKey;
          const cellDate = new Date(year, month, day);
          const isFuture = cellDate > today && !isToday;

          return (
            <button
              key={day}
              onClick={() => openDay(day, dayEntries)}
              className={[
                "relative flex flex-col gap-0.5 rounded-xl p-1.5 text-left transition-all min-h-[64px] border",
                hasEntry
                  ? "bg-rose-50 hover:bg-rose-100 border-rose-100"
                  : "bg-white hover:bg-gray-50 border-gray-100",
                isToday ? "ring-2 ring-rose-400 ring-offset-1" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {/* Day number */}
              <span
                className={[
                  "text-sm font-semibold leading-none",
                  isToday
                    ? "text-rose-500"
                    : hasEntry
                    ? "text-gray-800"
                    : isFuture
                    ? "text-gray-300"
                    : "text-gray-400",
                ].join(" ")}
              >
                {day}
              </span>

              {/* Entry indicator */}
              {hasEntry && (
                <div className="space-y-0.5 mt-0.5">
                  <div className="flex items-center gap-0.5">
                    <HeartIcon className="w-2.5 h-2.5 text-rose-400" />
                    {dayEntries.length > 1 && (
                      <span className="text-[9px] font-semibold text-rose-500">
                        {dayEntries.length}
                      </span>
                    )}
                  </div>
                  {dayEntries[0].energy_level != null && (
                    <p className="text-[10px] leading-none text-rose-600 font-medium">
                      Energy: {dayEntries[0].energy_level}
                    </p>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 px-4 py-3 border-t border-gray-100 bg-gray-50/50">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-sm bg-rose-50 border border-rose-100" />
          <span className="text-[11px] text-gray-400">Check-in logged</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-sm bg-white border-2 border-rose-400" />
          <span className="text-[11px] text-gray-400">Today</span>
        </div>
        <span className="text-[11px] text-gray-400">· Click any day to view details</span>
      </div>

      {/* Slide-in detail panel */}
      {panelDate && (
        <DayPanel
          date={panelDate}
          entries={panelEntries}
          wearableData={panelWearable}
          readonly={readonly}
          onClose={() => setPanelDate(null)}
        />
      )}
    </div>
  );
}
