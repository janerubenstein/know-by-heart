// Analytics tab at /provider/patients/[patientId]/analytics
//
// Stacked layout (no internal tabs):
//   1. Health Status (PRO score card)
//   2. Report generator + past reports list
//   3. Health Trends charts (last 30 days)
//   4. Custom Analysis (correlation tool)
//
// Auth + connection are verified by the parent layout.tsx.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  CARDIAC_SYMPTOMS,
  type CheckIn,
  type VitalDataPoint,
  type SymptomFrequency,
  type AdherenceSummary,
  type WearableDataPoint,
  type WearableRow,
  type Report,
  type ComputedScore,
  type ProResponseDetail,
} from "@/lib/types";
import { recomputeAndSaveScores, enrichResponses } from "@/lib/pro/scoring";
import ProviderAnalyticsClient from "./ProviderAnalyticsClient";

function resolvePatientName(
  displayName: string | null | undefined,
  firstName: string | null | undefined,
  email: string | null | undefined,
): string {
  if (displayName) return displayName;
  if (firstName) return firstName;
  if (email) return email.split("@")[0];
  return "Patient";
}

// Shared selector for pro_scores rows
const PRO_SCORES_SELECT =
  "composite_score, subscale_scores, baseline_subscale_scores_30d, items_answered, items_total, baseline_30d, trend_direction, window_start, window_end, computed_at";

// Cast a raw pro_scores DB row to ComputedScore
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToComputedScore(row: any): ComputedScore {
  return {
    composite_score:              row.composite_score,
    subscale_scores:              (row.subscale_scores as Record<string, number | null>) ?? {},
    baseline_subscale_scores_30d: (row.baseline_subscale_scores_30d as Record<string, number | null>) ?? {},
    items_answered:               row.items_answered ?? 0,
    items_total:                  row.items_total ?? 9,
    baseline_30d:                 row.baseline_30d,
    trend_direction:              row.trend_direction as ComputedScore["trend_direction"],
    window_start:                 row.window_start ?? "",
    window_end:                   row.window_end ?? "",
  };
}

export default async function ProviderAnalyticsPage({
  params,
}: {
  params: Promise<{ patientId: string }>;
}) {
  const { patientId } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Resolve patient name
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("display_name, first_name")
    .eq("user_id", patientId)
    .single();

  let patientEmail: string | null = null;
  if (!profile?.display_name && !profile?.first_name) {
    try {
      const svc = createServiceClient();
      const { data } = await svc.auth.admin.getUserById(patientId);
      patientEmail = data.user?.email ?? null;
    } catch {
      // best-effort
    }
  }
  const patientName = resolvePatientName(profile?.display_name, profile?.first_name, patientEmail);

  // Date ranges
  const since30 = new Date();
  since30.setDate(since30.getDate() - 30);
  const sinceDate = since30.toISOString().split("T")[0];

  const since14 = new Date();
  since14.setDate(since14.getDate() - 14);
  const today = new Date().toISOString().split("T")[0];

  // Parallel fetch: trends data + PRO data
  const [
    { data: checkIns },
    { data: wearableRows },
    { data: reportRows },
    { data: initialScoreRows },
    { data: proResponseRows },
  ] = await Promise.all([
    supabase
      .from("check_ins")
      .select("*")
      .eq("user_id", patientId)
      .gte("created_at", since30.toISOString())
      .order("created_at", { ascending: true }),
    supabase
      .from("wearable_data_resolved")
      .select("*")
      .eq("user_id", patientId)
      .gte("date", sinceDate)
      .order("date", { ascending: true }),
    supabase
      .from("reports")
      .select("id, generated_at, date_range_from, date_range_to, content, provider_user_id")
      .eq("user_id", patientId)
      .order("generated_at", { ascending: false })
      .limit(20),
    supabase
      .from("pro_scores")
      .select(PRO_SCORES_SELECT)
      .eq("user_id", patientId)
      .order("computed_at", { ascending: false })
      .limit(1),
    supabase
      .from("pro_responses")
      .select("item_id, response_value, created_at")
      .eq("user_id", patientId)
      .gte("created_at", since14.toISOString())
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  // If score is absent or stale (>24h), recompute then re-read
  const initialScoreRow = initialScoreRows?.[0];
  console.log("[analytics/page] pro_scores rows:", JSON.stringify(initialScoreRows));
  const scoreAge = initialScoreRow
    ? Date.now() - new Date(initialScoreRow.computed_at).getTime()
    : Infinity;

  let scoreRow = initialScoreRow;
  if (scoreAge > 24 * 60 * 60 * 1000) {
    await recomputeAndSaveScores(patientId);
    const { data: refreshed } = await supabase
      .from("pro_scores")
      .select(PRO_SCORES_SELECT)
      .eq("user_id", patientId)
      .order("computed_at", { ascending: false })
      .limit(1);
    if (refreshed?.[0]) scoreRow = refreshed[0];
  }

  const proScore: ComputedScore | null = scoreRow ? rowToComputedScore(scoreRow) : null;
  const lastAssessmentDate: string | null = scoreRow?.computed_at ?? null;

  const allResponses: ProResponseDetail[] = enrichResponses(
    (proResponseRows ?? []) as Array<{ item_id: string; response_value: number | null; created_at: string }>,
  );

  // ── Build chart structures ─────────────────────────────────────────────────

  const typedCheckIns = (checkIns ?? []) as CheckIn[];
  const typedWearable = (wearableRows ?? []) as WearableRow[];
  const typedReports  = (reportRows ?? []) as Report[];

  const hasCheckIns  = typedCheckIns.length > 0;
  const hasWearables = typedWearable.length > 0;

  const vitalData: VitalDataPoint[] = typedCheckIns.map((e) => ({
    date:      new Date(e.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    timestamp: new Date(e.created_at).getTime(),
    energy:    e.energy_level,
    stress:    e.stress_level,
    mood:      e.mood,
    sleep:     e.sleep_hours,
  }));

  const countMap: Record<string, number> = {};
  for (const entry of typedCheckIns) {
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
  for (const entry of typedCheckIns) {
    if (entry.medication_adherence === "yes")          adherence.yes++;
    else if (entry.medication_adherence === "partial") adherence.partial++;
    else if (entry.medication_adherence === "no")      adherence.no++;
    if (entry.medication_adherence) adherence.total++;
  }

  const wearableData: WearableDataPoint[] = typedWearable.map((row) => {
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
    <ProviderAnalyticsClient
      patientId={patientId}
      patientName={patientName}
      currentProviderId={user.id}
      hasWearables={hasWearables}
      hasCheckIns={hasCheckIns}
      defaultFrom={sinceDate}
      defaultTo={today}
      vitalData={vitalData}
      symptomFrequency={symptomFrequency}
      adherence={adherence}
      wearableData={wearableData}
      reports={typedReports}
      proScore={proScore}
      allResponses={allResponses}
      lastAssessmentDate={lastAssessmentDate}
    />
  );
}
