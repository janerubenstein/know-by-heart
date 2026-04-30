// lib/pro/checkBaselineDue.ts
//
// Returns true if the patient's activity baseline is due for a refresh.
//
// True when:
//   - No activity_baselines row exists (legacy user who never completed the
//     onboarding baseline step, or new user who skipped it).
//   - The most recent baseline row is older than 90 days.
//
// Called server-side (after check-in save, from onboarding) to decide whether
// to show the quarterly re-ask modal.

import { createClient } from "@/lib/supabase/server";

export async function isQuarterlyBaselineDue(userId: string): Promise<boolean> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("activity_baselines")
    .select("created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  // No baseline yet — prompt them to fill one in via the modal.
  if (!data) return true;

  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  return new Date(data.created_at) < ninetyDaysAgo;
}
