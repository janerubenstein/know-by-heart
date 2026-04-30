// lib/pro/scoring.ts
//
// PRO scoring engine. Server-side only — uses createClient().
//
// Exports:
//   computeScores(userId, condition) → ComputedScore   (live, from pro_responses)
//   recomputeAndSaveScores(userId)   → void            (compute + write pro_scores row)
//   enrichResponses(rows)            → ProResponseDetail[]   (attach question/label)
//   getResponseLabel(itemId, value)  → string

import { createClient } from "@/lib/supabase/server";
import { PRO_ITEM_BANK } from "./itemBank";
import type { ComputedScore, ProResponseDetail } from "@/lib/types";

// ─── Static lookups built from item bank ─────────────────────────────────────

type ItemMeta = { subscale: string; condition: string; category: string };
const ITEM_META: Record<string, ItemMeta> = {};
const ITEM_OPTIONS: Record<string, Array<{ label: string; value: number | null }>> = {};
const ITEM_QUESTION: Record<string, string> = {};

for (const item of PRO_ITEM_BANK) {
  ITEM_META[item.id] = {
    subscale: item.subscale ?? "__default",
    condition: item.condition,
    category: item.category,
  };
  ITEM_OPTIONS[item.id] = item.response_options;
  ITEM_QUESTION[item.id] = item.question;
}

// All subscales per condition (in definition order, de-duped)
const SUBSCALES_BY_CONDITION: Record<string, string[]> = {};
for (const item of PRO_ITEM_BANK) {
  if (item.category !== "pro_core" || item.condition === "all") continue;
  const key = item.condition;
  const sub = item.subscale ?? "__default";
  if (!SUBSCALES_BY_CONDITION[key]) SUBSCALES_BY_CONDITION[key] = [];
  if (!SUBSCALES_BY_CONDITION[key].includes(sub)) SUBSCALES_BY_CONDITION[key].push(sub);
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function normalizeScoringCondition(
  condition: string,
): "cad" | "heart_failure" | "afib" | "hypertension" {
  const lower = condition.toLowerCase();
  if (lower.includes("coronary") || lower.includes("cad") || lower.includes("angina"))
    return "cad";
  if (lower.includes("heart failure") || lower.includes("chf")) return "heart_failure";
  if (
    lower.includes("atrial") ||
    lower.includes("afib") ||
    lower.includes("a-fib") ||
    lower.includes("flutter")
  )
    return "afib";
  if (lower.includes("hypertension") || lower.includes("high blood pressure"))
    return "hypertension";
  return "cad";
}

type RawRow = { item_id: string; response_value: number | null; created_at: string };

/** Compute subscale and composite scores from a set of raw pro_response rows. */
function computeFromRows(
  rows: RawRow[],
  conditionKey: string,
): { composite: number | null; subscales: Record<string, number | null> } {
  // Keep only the most recent response per item_id
  const latestByItem = new Map<string, RawRow>();
  for (const r of rows) {
    const existing = latestByItem.get(r.item_id);
    if (!existing || r.created_at > existing.created_at) {
      latestByItem.set(r.item_id, r);
    }
  }

  // Filter to pro_core items for this condition
  const coreRows = [...latestByItem.values()].filter((r) => {
    const meta = ITEM_META[r.item_id];
    return meta?.category === "pro_core" && meta.condition === conditionKey;
  });

  // Sum valid (non-null) values per subscale
  const sumBySubscale: Record<string, { total: number; count: number }> = {};
  for (const r of coreRows) {
    if (r.response_value === null) continue;
    const sub = ITEM_META[r.item_id]?.subscale ?? "__default";
    if (!sumBySubscale[sub]) sumBySubscale[sub] = { total: 0, count: 0 };
    sumBySubscale[sub].total += r.response_value;
    sumBySubscale[sub].count++;
  }

  // Build subscale score map — all subscales for this condition
  const allSubs = SUBSCALES_BY_CONDITION[conditionKey] ?? [];
  const subscaleScores: Record<string, number | null> = {};
  for (const sub of allSubs) {
    const s = sumBySubscale[sub];
    subscaleScores[sub] = s && s.count > 0 ? Math.round((s.total / s.count) * 10) / 10 : null;
  }

  // Composite = mean of non-null subscale scores
  const nonNull = Object.values(subscaleScores).filter((v): v is number => v !== null);
  const composite =
    nonNull.length > 0 ? Math.round((nonNull.reduce((a, b) => a + b, 0) / nonNull.length) * 10) / 10 : null;

  return { composite, subscales: subscaleScores };
}

function toDateKey(d: Date): string {
  return d.toISOString().split("T")[0];
}

// ─── computeScores ────────────────────────────────────────────────────────────

export async function computeScores(userId: string, condition: string): Promise<ComputedScore> {
  const supabase = await createClient();
  const conditionKey = normalizeScoringCondition(condition);

  const now = new Date();
  const day30 = new Date(now);
  day30.setDate(now.getDate() - 30);
  const day14 = new Date(now);
  day14.setDate(now.getDate() - 14);
  const day7 = new Date(now);
  day7.setDate(now.getDate() - 7);

  // Single DB fetch covering the full 30-day window (used for both windows)
  const { data } = await supabase
    .from("pro_responses")
    .select("item_id, response_value, created_at")
    .eq("user_id", userId)
    .gte("created_at", day30.toISOString())
    .order("created_at", { ascending: true });

  const all = (data ?? []) as RawRow[];
  const window14 = all.filter((r) => r.created_at >= day14.toISOString());
  const recent7  = all.filter((r) => r.created_at >= day7.toISOString());
  const prior7   = all.filter(
    (r) => r.created_at >= day14.toISOString() && r.created_at < day7.toISOString(),
  );

  // 14-day window (current score)
  const { composite, subscales } = computeFromRows(window14, conditionKey);

  // 30-day baseline
  const { composite: baseline30, subscales: subscales30 } = computeFromRows(all, conditionKey);

  // Trend direction: compare last 7 days vs prior 7 days
  const { composite: recentComp } = computeFromRows(recent7, conditionKey);
  const { composite: priorComp }  = computeFromRows(prior7,  conditionKey);

  let trendDirection: ComputedScore["trend_direction"] = null;
  if (recentComp !== null && priorComp !== null) {
    const delta = recentComp - priorComp;
    trendDirection = delta >= 5 ? "improving" : delta <= -5 ? "worsening" : "stable";
  }

  // items_answered: distinct pro_core items for this condition with a non-null value
  const answeredIds = new Set(
    window14
      .filter((r) => {
        const m = ITEM_META[r.item_id];
        return m?.category === "pro_core" && m.condition === conditionKey && r.response_value !== null;
      })
      .map((r) => r.item_id),
  );

  return {
    composite_score:               composite,
    subscale_scores:               subscales,
    baseline_subscale_scores_30d:  subscales30,
    items_answered:                answeredIds.size,
    items_total:                   9,
    baseline_30d:                  baseline30,
    trend_direction:               trendDirection,
    window_start:                  toDateKey(day14),
    window_end:                    toDateKey(now),
  };
}

// ─── recomputeAndSaveScores ───────────────────────────────────────────────────

export async function recomputeAndSaveScores(userId: string): Promise<void> {
  try {
    const supabase = await createClient();

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("condition")
      .eq("user_id", userId)
      .maybeSingle();

    const condition = profile?.condition ?? "";
    const scores = await computeScores(userId, condition);

    await supabase.from("pro_scores").insert({
      user_id:                      userId,
      composite_score:              scores.composite_score,
      subscale_scores:              scores.subscale_scores,
      baseline_subscale_scores_30d: scores.baseline_subscale_scores_30d,
      items_answered:               scores.items_answered,
      items_total:                  scores.items_total,
      baseline_30d:                 scores.baseline_30d,
      trend_direction:              scores.trend_direction,
      window_start:                 scores.window_start,
      window_end:                   scores.window_end,
    });
  } catch (err) {
    // Scoring failure must never block the caller (check-in, page load, etc.)
    console.error("[recomputeAndSaveScores] failed:", err);
  }
}

// ─── enrichResponses ──────────────────────────────────────────────────────────
// Map raw pro_response rows to display-ready objects (question text + label).

export function getResponseLabel(itemId: string, value: number | null): string {
  const options = ITEM_OPTIONS[itemId];
  if (!options) return "—";
  const match = options.find((o) => o.value === value);
  return match?.label ?? "—";
}

export function enrichResponses(
  rows: Array<{ item_id: string; response_value: number | null; created_at: string }>,
): ProResponseDetail[] {
  return rows.map((r) => ({
    item_id:        r.item_id,
    question:       ITEM_QUESTION[r.item_id] ?? "Unknown question",
    response_label: getResponseLabel(r.item_id, r.response_value),
    response_value: r.response_value,
    created_at:     r.created_at,
  }));
}
