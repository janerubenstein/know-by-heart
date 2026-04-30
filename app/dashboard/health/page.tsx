// /dashboard/health — My Health hub.
// Server component: auth guard + data fetching for the Analytics tab.
// Tab switching and component rendering is handled by HealthClient.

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
  type ComputedScore,
  type ProScorePoint,
  type ProResponseDetail,
} from "@/lib/types";
import { enrichResponses } from "@/lib/pro/scoring";
import HealthClient from "./HealthClient";

export default async function HealthPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Date range defaults — last 30 days, used for both report defaults and trends
  const today = new Date();
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(today.getDate() - 30);

  const fmt = (d: Date) => d.toISOString().split("T")[0]; // YYYY-MM-DD
  const defaultTo   = fmt(today);
  const defaultFrom = fmt(thirtyDaysAgo);
  const sinceISO    = thirtyDaysAgo.toISOString();

  // Date range for PRO window
  const fourteenDaysAgo = new Date();
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
  const since14ISO = fourteenDaysAgo.toISOString();

  // Fetch all data in parallel
  const [
    { data: rawEntries },
    { data: wearableRows },
    { data: wearableSample },
    { data: latestScoreRows },
    { data: scoreHistoryRows },
    { data: proResponseRows },
  ] = await Promise.all([
    supabase
      .from("check_ins")
      .select("*")
      .eq("user_id", user.id)
      .gte("created_at", sinceISO)
      .order("created_at", { ascending: true }),
    supabase
      .from("wearable_data_resolved")
      .select("*")
      .eq("user_id", user.id)
      .gte("date", defaultFrom)
      .order("date", { ascending: true }),
    // count: exact on a complex view is unreliable in PostgREST — use maybeSingle instead
    supabase
      .from("wearable_data_resolved")
      .select("date")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle(),
    // Most recent pro_scores row (current score)
    supabase
      .from("pro_scores")
      .select("composite_score, subscale_scores, baseline_subscale_scores_30d, items_answered, items_total, baseline_30d, trend_direction, window_start, window_end")
      .eq("user_id", user.id)
      .order("computed_at", { ascending: false })
      .limit(1),
    // Last 8 pro_scores for sparkline (ascending for chart order)
    supabase
      .from("pro_scores")
      .select("composite_score, computed_at")
      .eq("user_id", user.id)
      .order("computed_at", { ascending: false })
      .limit(8),
    // Last 14 days of pro_responses (for "recent answers" in detail panel)
    supabase
      .from("pro_responses")
      .select("item_id, response_value, created_at")
      .eq("user_id", user.id)
      .gte("created_at", since14ISO)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  // Build PRO score from latest stored row
  console.log("[health/page] pro_scores rows:", JSON.stringify(latestScoreRows));
  const latestRow = latestScoreRows?.[0];
  const proScore: ComputedScore | null = latestRow
    ? {
        composite_score:              latestRow.composite_score,
        subscale_scores:              (latestRow.subscale_scores as Record<string, number | null>) ?? {},
        baseline_subscale_scores_30d: (latestRow.baseline_subscale_scores_30d as Record<string, number | null>) ?? {},
        items_answered:               latestRow.items_answered ?? 0,
        items_total:                  latestRow.items_total ?? 9,
        baseline_30d:                 latestRow.baseline_30d,
        trend_direction:              latestRow.trend_direction as ComputedScore["trend_direction"],
        window_start:                 latestRow.window_start ?? "",
        window_end:                   latestRow.window_end ?? "",
      }
    : null;

  // Sparkline history — reverse so oldest→newest for the chart
  const scoreHistory: ProScorePoint[] = ((scoreHistoryRows ?? []) as ProScorePoint[]).reverse();

  // Enrich recent responses with question text and response labels
  const recentResponses: ProResponseDetail[] = enrichResponses(
    (proResponseRows ?? []) as Array<{ item_id: string; response_value: number | null; created_at: string }>,
  );

  const entries     = (rawEntries ?? []) as CheckIn[];
  const hasCheckIns = entries.length > 0;
  const hasWearables = wearableSample != null;

  // ── Process check-in data into TrendsCharts-ready structures ──────────────

  const vitalData: VitalDataPoint[] = entries.map((e) => ({
    date: new Date(e.created_at).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    timestamp: new Date(e.created_at).getTime(),
    energy: e.energy_level,
    stress: e.stress_level,
    mood:   e.mood,
    sleep:  e.sleep_hours,
  }));

  const countMap: Record<string, number> = {};
  for (const entry of entries) {
    if (!entry.symptoms) continue;
    for (const tag of entry.symptoms.split(",").map((s) => s.trim())) {
      if ((CARDIAC_SYMPTOMS as readonly string[]).includes(tag)) {
        countMap[tag] = (countMap[tag] ?? 0) + 1;
      }
    }
  }
  const symptomFrequency: SymptomFrequency[] = Object.entries(countMap)
    .map(([symptom, count]) => ({ symptom, count }))
    .sort((a, b) => b.count - a.count);

  const adherence: AdherenceSummary = { yes: 0, partial: 0, no: 0, total: 0 };
  for (const entry of entries) {
    if (entry.medication_adherence === "yes")     adherence.yes++;
    else if (entry.medication_adherence === "partial") adherence.partial++;
    else if (entry.medication_adherence === "no") adherence.no++;
    if (entry.medication_adherence) adherence.total++;
  }

  const wearableData: WearableDataPoint[] = (wearableRows ?? []).map((row: WearableRow) => {
    const [y, m, d] = row.date.split("-").map(Number);
    return {
      date:               new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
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
    <HealthClient
      userId={user.id}
      hasWearables={hasWearables}
      hasCheckIns={hasCheckIns}
      defaultFrom={defaultFrom}
      defaultTo={defaultTo}
      vitalData={vitalData}
      symptomFrequency={symptomFrequency}
      adherence={adherence}
      wearableData={wearableData}
      proScore={proScore}
      scoreHistory={scoreHistory}
      recentResponses={recentResponses}
    />
  );
}
