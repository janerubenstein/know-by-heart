// Trends page at /dashboard/trends.
// Fetches the last 30 days of check-ins server-side,
// processes the data into chart-ready structures,
// and hands it to the client TrendsCharts component.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  CARDIAC_SYMPTOMS,
  type CheckIn,
  type VitalDataPoint,
  type SymptomFrequency,
  type AdherenceSummary,
  type WearableDataPoint,
  type WearableRow,
} from "@/lib/types";
import TrendsCharts from "./TrendsCharts";

export default async function TrendsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Fetch last 30 days
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const sinceDate = since.toISOString().split("T")[0]; // "YYYY-MM-DD"

  const [{ data: entries }, { data: wearableRows }] = await Promise.all([
    supabase
      .from("check_ins")
      .select("*")
      .eq("user_id", user.id)
      .gte("created_at", since.toISOString())
      .order("created_at", { ascending: true }),
    supabase
      .from("wearable_data_resolved")
      .select("*")
      .eq("user_id", user.id)
      .gte("date", sinceDate)
      .order("date", { ascending: true }),
  ]);

  const hasCheckIns = entries && entries.length > 0;
  const hasWearables = wearableRows && wearableRows.length > 0;

  if (!hasCheckIns && !hasWearables) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-base font-semibold text-gray-900">Trends</h1>
          <p className="mt-1 text-gray-500">Your health patterns over the last 30 days.</p>
        </div>
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-gray-400">No data yet.</p>
          <p className="mt-1 text-base text-gray-400">
            Complete a few{" "}
            <a href="/dashboard/checkin" className="text-rose-600 hover:underline">
              daily check-ins
            </a>{" "}
            or{" "}
            <a href="/dashboard/wearables" className="text-rose-600 hover:underline">
              import wearable data
            </a>{" "}
            to see trends here.
          </p>
        </div>
      </div>
    );
  }

  const typedEntries = (entries ?? []) as CheckIn[];

  // ── Vitals over time ──────────────────────────────────────────────────────
  // Each entry becomes one data point; dates formatted for display
  const vitalData: VitalDataPoint[] = typedEntries.map((e) => ({
    date: new Date(e.created_at).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    timestamp: new Date(e.created_at).getTime(),
    energy: e.energy_level,
    stress: e.stress_level,
    mood: e.mood,
    sleep: e.sleep_hours,
  }));

  // ── Symptom frequency ─────────────────────────────────────────────────────
  // Count how often each known symptom appears across all entries
  const countMap: Record<string, number> = {};
  for (const entry of typedEntries) {
    if (!entry.symptoms) continue;
    const tags = entry.symptoms.split(",").map((s) => s.trim());
    for (const tag of tags) {
      if ((CARDIAC_SYMPTOMS as readonly string[]).includes(tag)) {
        countMap[tag] = (countMap[tag] ?? 0) + 1;
      }
    }
  }
  const symptomFrequency: SymptomFrequency[] = Object.entries(countMap)
    .map(([symptom, count]) => ({ symptom, count }))
    .sort((a, b) => b.count - a.count);

  // ── Medication adherence ──────────────────────────────────────────────────
  const adherence: AdherenceSummary = { yes: 0, partial: 0, no: 0, total: 0 };
  for (const entry of typedEntries) {
    if (entry.medication_adherence === "yes") adherence.yes++;
    else if (entry.medication_adherence === "partial") adherence.partial++;
    else if (entry.medication_adherence === "no") adherence.no++;
    if (entry.medication_adherence) adherence.total++;
  }

  // ── Wearable data points ──────────────────────────────────────────────────
  // Convert DB rows to chart-ready points with formatted display dates.
  const wearableData: WearableDataPoint[] = (wearableRows ?? []).map((row: WearableRow) => {
    const [y, m, d] = row.date.split("-").map(Number);
    const displayDate = new Date(y, m - 1, d).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    return {
      date:               displayDate,
      timestamp:          new Date(y, m - 1, d).getTime(),
      resting_heart_rate: row.resting_heart_rate ?? null,
      hrv_ms:             row.hrv_ms             ?? null,
      oxygen_saturation:  row.oxygen_saturation  ?? null,
      step_count:         row.step_count         ?? null,
      sleep_hours:        row.sleep_hours        ?? null,
      flights_climbed:    row.flights_climbed    ?? null,
      recovery_score:     row.recovery_score     ?? null,
      strain_score:       row.strain_score       ?? null,
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-base font-semibold text-gray-900">Trends</h1>
        <p className="mt-1 text-gray-500">
          Your health patterns over the last 30 days
          {hasCheckIns ? ` — ${typedEntries.length} check-in${typedEntries.length !== 1 ? "s" : ""}` : ""}.
        </p>
      </div>

      <TrendsCharts
        vitalData={vitalData}
        symptomFrequency={symptomFrequency}
        adherence={adherence}
        wearableData={wearableData}
      />
    </div>
  );
}
