// lib/pro/selectItems.ts
//
// Rotation and selection algorithm for the Daily Function check-in step.
//
// selectItemsForCheckIn(userId, condition) → 3 PROItems to show this check-in.
//
// Algorithm:
//   1. Map the patient's condition string to a bank key (cad / heart_failure /
//      afib / hypertension). Defaults to cad for "multiple" / "other".
//   2. For each of the 3 subscales in that bank, pick the item with the fewest
//      responses in the past 90 days. Tiebreak by rotation_order (1 → 2 → 3).
//      Brand-new patients (fewer than 3 total responses) always get
//      rotation_order 1 from each subscale.
//   3. Optionally replace one core slot with a non-core item (symptom_denial,
//      diet_snapshot, or medication_side_effects) based on recency rules.
//      The replaced slot is the one most recently answered (to avoid showing
//      the same subscale twice in a row).

import { createClient } from "@/lib/supabase/server";
import { PRO_ITEM_BANK, type PROItem } from "./itemBank";

// ─── Condition normaliser ─────────────────────────────────────────────────────

function normalizeCondition(condition: string): "cad" | "heart_failure" | "afib" | "hypertension" {
  const lower = condition.toLowerCase();
  if (lower.includes("coronary") || lower.includes("cad") || lower.includes("angina")) return "cad";
  if (lower.includes("heart failure") || lower.includes("chf")) return "heart_failure";
  if (lower.includes("atrial") || lower.includes("afib") || lower.includes("a-fib") || lower.includes("flutter")) return "afib";
  if (lower.includes("hypertension") || lower.includes("high blood pressure")) return "hypertension";
  // "Multiple conditions", "Other / Not sure", unknown → default to CAD bank
  return "cad";
}

// ─── Main selection function ──────────────────────────────────────────────────

export async function selectItemsForCheckIn(
  userId: string,
  condition: string
): Promise<PROItem[]> {
  const supabase = await createClient();
  const conditionKey = normalizeCondition(condition);

  // Fetch last 90 days of pro_responses so we can count per item
  const since90 = new Date();
  since90.setDate(since90.getDate() - 90);

  const { data: responses } = await supabase
    .from("pro_responses")
    .select("item_id, created_at")
    .eq("user_id", userId)
    .gte("created_at", since90.toISOString());

  // Build per-item response stats
  const statsByItem: Record<string, { count: number; latestMs: number }> = {};
  for (const r of responses ?? []) {
    if (!statsByItem[r.item_id]) statsByItem[r.item_id] = { count: 0, latestMs: 0 };
    statsByItem[r.item_id].count++;
    const ms = new Date(r.created_at).getTime();
    if (ms > statsByItem[r.item_id].latestMs) statsByItem[r.item_id].latestMs = ms;
  }

  const totalResponses = Object.values(statsByItem).reduce((s, v) => s + v.count, 0);
  const isBrandNew = totalResponses < 3;

  // Get all pro_core items for this condition
  const coreItems = PRO_ITEM_BANK.filter(
    (item) => item.category === "pro_core" && item.condition === conditionKey
  );

  // Group by subscale
  const bySubscale: Record<string, PROItem[]> = {};
  for (const item of coreItems) {
    const sub = item.subscale ?? "__default";
    (bySubscale[sub] ??= []).push(item);
  }

  // Pick one item per subscale
  let selectedCore: PROItem[] = [];
  for (const items of Object.values(bySubscale)) {
    if (isBrandNew) {
      // Brand-new: always show rotation 1
      const r1 = items.find((i) => i.rotation_order === 1);
      if (r1) selectedCore.push(r1);
    } else {
      // Pick item with fewest responses; tiebreak by rotation_order
      const sorted = [...items].sort((a, b) => {
        const aCount = statsByItem[a.id]?.count ?? 0;
        const bCount = statsByItem[b.id]?.count ?? 0;
        if (aCount !== bCount) return aCount - bCount;
        return a.rotation_order - b.rotation_order;
      });
      selectedCore.push(sorted[0]);
    }
  }

  selectedCore = selectedCore.slice(0, 3);

  // ── Non-core replacement logic ───────────────────────────────────────────────

  const since14Ms = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const since7Ms  = Date.now() -  7 * 24 * 60 * 60 * 1000;

  // Find most recent response for each non-core category
  const denialItems = PRO_ITEM_BANK.filter((i) => i.category === "symptom_denial");
  const lastDenialMs = Math.max(
    0,
    ...denialItems.map((i) => statsByItem[i.id]?.latestMs ?? 0)
  );
  const lastDietMs    = statsByItem["diet_1"]?.latestMs ?? 0;
  const lastMedSideMs = statsByItem["med_sideeffect_generic"]?.latestMs ?? 0;

  // Fetch medications to see if the med_sideeffect item applies
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("medications")
    .eq("user_id", userId)
    .maybeSingle();
  const hasMeds =
    Array.isArray(profile?.medications) &&
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (profile.medications as any[]).some((m) => m.active);

  let replacementItem: PROItem | null = null;

  if (lastDenialMs < since14Ms) {
    // Pick the denial item in rotation with the fewest responses
    const nextDenial = [...denialItems]
      .sort((a, b) => {
        const aCount = statsByItem[a.id]?.count ?? 0;
        const bCount = statsByItem[b.id]?.count ?? 0;
        if (aCount !== bCount) return aCount - bCount;
        return a.rotation_order - b.rotation_order;
      })[0];
    replacementItem = nextDenial ?? null;
  } else if (lastDietMs < since7Ms) {
    replacementItem = PRO_ITEM_BANK.find((i) => i.id === "diet_1") ?? null;
  } else if (hasMeds && lastMedSideMs < since14Ms) {
    replacementItem = PRO_ITEM_BANK.find((i) => i.id === "med_sideeffect_generic") ?? null;
  }

  if (replacementItem && selectedCore.length > 0) {
    // Replace the slot from the subscale the patient answered most recently,
    // so the same subscale doesn't appear twice in back-to-back check-ins.
    const replaceTarget = [...selectedCore].sort(
      (a, b) =>
        (statsByItem[b.id]?.latestMs ?? 0) - (statsByItem[a.id]?.latestMs ?? 0)
    )[0];
    const idx = selectedCore.indexOf(replaceTarget);
    if (idx >= 0) selectedCore[idx] = replacementItem;
  }

  return selectedCore;
}
