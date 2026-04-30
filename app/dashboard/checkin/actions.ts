"use server";

// Server actions: save or update a check-in entry, fetch PRO items,
// and save activity baselines (for the quarterly re-ask modal).
//
// saveCheckIn  — inserts a new row + optional pro_responses. On unique-constraint
//               violation (another tab already submitted today), returns the
//               existing row so the client can switch to edit mode.
//               On success returns { success, checkInId, baselineDue } —
//               the client handles redirect and the optional baseline modal.
//
// updateCheckIn — updates an existing row by id (edit-in-place for same-day edits).
//                Upserts pro_responses if provided. On success returns
//                { success, checkInId, baselineDue }.
//
// getProItemsForCheckIn — returns the 3 PRO items to show this session.
//
// saveActivityBaseline — inserts an activity_baselines row (quarterly modal).

import { createClient } from "@/lib/supabase/server";
import type { CheckIn, ActivityBaselineInput } from "@/lib/types";
import type { PROItem } from "@/lib/pro/itemBank";
import { PRO_ITEM_BANK } from "@/lib/pro/itemBank";
import { selectItemsForCheckIn } from "@/lib/pro/selectItems";
import { isQuarterlyBaselineDue } from "@/lib/pro/checkBaselineDue";
import { recomputeAndSaveScores } from "@/lib/pro/scoring";

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseScore(raw: FormDataEntryValue | null, field: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 1 || value > 10) {
    throw new Error(`${field} must be between 1 and 10.`);
  }
  return value;
}

function parseOptionalNumber(
  raw: FormDataEntryValue | null,
  field: string,
  { min, max }: { min: number; max: number }
): number | null {
  if (raw == null || String(raw).trim() === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${field} must be between ${min} and ${max}.`);
  }
  return value;
}

// Shared form-data parsing — used by both save and update.
function parseFormData(formData: FormData, userId: string) {
  const medicationsTakenRaw = formData.get("medications_taken") as string;
  const medications_taken: string[] = medicationsTakenRaw
    ? JSON.parse(medicationsTakenRaw)
        .map((s: unknown) => String(s).trim())
        .filter(Boolean)
        .slice(0, 30)
    : [];

  const profileMedsRaw   = formData.get("profile_meds_count") as string;
  const profileMedsCount = profileMedsRaw ? Number(profileMedsRaw) : 0;

  let medication_adherence = (formData.get("medication_adherence") as string) || "";
  if (profileMedsCount > 0) {
    const taken = medications_taken.length;
    if (taken === profileMedsCount) medication_adherence = "yes";
    else if (taken === 0)          medication_adherence = "no";
    else                           medication_adherence = "partial";
  }
  if (medication_adherence && !["yes", "no", "partial"].includes(medication_adherence)) {
    throw new Error("Medication adherence value is invalid.");
  }

  const systolic  = parseOptionalNumber(formData.get("blood_pressure_systolic"),  "Systolic BP",  { min: 60,  max: 250 });
  const diastolic = parseOptionalNumber(formData.get("blood_pressure_diastolic"), "Diastolic BP", { min: 40,  max: 150 });
  if ((systolic == null) !== (diastolic == null)) {
    throw new Error("Please enter both systolic and diastolic blood pressure values.");
  }
  if (systolic != null && diastolic != null && systolic <= diastolic) {
    throw new Error("Systolic blood pressure should be higher than diastolic.");
  }

  const sleepHours = parseOptionalNumber(formData.get("sleep_hours"), "Sleep hours", { min: 0, max: 24 });
  const weight     = parseOptionalNumber(formData.get("weight_lbs"),   "Weight",      { min: 50, max: 700 });

  const sodiumIntake = (formData.get("sodium_intake") as string) || null;
  if (sodiumIntake && !["low", "moderate", "high"].includes(sodiumIntake)) {
    throw new Error("Sodium intake value is invalid.");
  }

  const rawSymptoms = (formData.get("symptoms") as string) || "";
  const normalizedSymptoms = Array.from(
    new Set(rawSymptoms.split(",").map((s) => s.trim()).filter(Boolean))
  ).slice(0, 20);

  return {
    user_id:                  userId,
    energy_level:             parseScore(formData.get("energy_level"), "Energy level"),
    sleep_hours:              sleepHours,
    stress_level:             parseScore(formData.get("stress_level"), "Stress level"),
    mood:                     parseScore(formData.get("mood_level"),   "Mood level"),
    blood_pressure_systolic:  systolic,
    blood_pressure_diastolic: diastolic,
    weight_lbs:               weight,
    sodium_intake:            sodiumIntake,
    symptoms:                 normalizedSymptoms.join(","),
    medications_taken,
    medication_adherence:     medication_adherence || null,
    medications:              (formData.get("medications")      as string)?.trim() || null,
    diet_notes:               (formData.get("diet_notes")       as string)?.trim() || null,
    exercise:                 (formData.get("exercise")         as string)?.trim() || null,
    additional_notes:         (formData.get("additional_notes") as string)?.trim() || null,
  };
}

// ─── Helper: persist pro_responses for a check-in ───────────────────────────
// Silently skips on error — a PRO parse failure must never block the check-in.
//
// Schema columns: user_id, check_in_id, condition (NOT NULL), item_id (NOT NULL),
//   category (NOT NULL), subscale, response_value, response_label,
//   responded_at (NOT NULL), created_at (NOT NULL).

async function savePROResponses(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  checkInId: string,
  formData: FormData,
  mode: "insert" | "upsert"
) {
  const raw = formData.get("pro_responses") as string | null;
  if (!raw) return;
  try {
    const items = JSON.parse(raw) as { item_id: string; value: number | null }[];
    if (items.length === 0) return;

    // Fetch the user's condition — needed for the NOT NULL condition column.
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("condition")
      .eq("user_id", userId)
      .maybeSingle();
    const condition = profile?.condition ?? "";

    // Build a lookup map from the item bank to get category, subscale, and labels.
    const itemById = new Map(PRO_ITEM_BANK.map((item) => [item.id, item]));

    const now = new Date().toISOString();
    const rows = items.map((r) => {
      const itemDef = itemById.get(r.item_id);
      const responseLabel =
        itemDef?.response_options.find((o) => o.value === r.value)?.label ?? null;
      return {
        user_id:        userId,
        check_in_id:    checkInId,
        condition,
        item_id:        r.item_id,
        category:       itemDef?.category ?? "pro_core",
        subscale:       itemDef?.subscale ?? null,
        response_value: r.value,
        response_label: responseLabel,
        responded_at:   now,
        created_at:     now,
      };
    });

    console.log("[savePROResponses] inserting", rows.length, "rows for check-in", checkInId, JSON.stringify(rows));

    if (mode === "upsert") {
      await supabase
        .from("pro_responses")
        .upsert(rows, { onConflict: "user_id,check_in_id,item_id" });
    } else {
      await supabase.from("pro_responses").insert(rows);
    }
  } catch {
    // JSON parse error or DB error — do not block the check-in save
  }
}

// ─── saveCheckIn ──────────────────────────────────────────────────────────────

export async function saveCheckIn(formData: FormData): Promise<
  | { success: true; checkInId: string; baselineDue: boolean }
  | { error: string }
  | { raceCondition: true; existingEntry: CheckIn | null; toast: string }
> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: "You must be logged in to save a check-in." };

    const fields = parseFormData(formData, user.id);

    const requestedDate = (formData.get("checkin_date") as string) || "";
    const todayKey = toLocalDateKey(new Date());
    let createdAtIso: string | null = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate <= todayKey) {
      createdAtIso = `${requestedDate}T12:00:00.000Z`;
    }

    // Compute days since last check-in (best-effort — stripped if column missing)
    let daysSinceLast: number | null = null;
    const since = createdAtIso ?? new Date().toISOString();
    const { data: lastRows } = await supabase
      .from("check_ins")
      .select("created_at")
      .eq("user_id", user.id)
      .lt("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1);
    if (lastRows?.[0]) {
      daysSinceLast = Math.round(
        (new Date(since).getTime() - new Date(lastRows[0].created_at).getTime()) / 86400000
      );
    }

    const entry: Record<string, unknown> = {
      ...fields,
      ...(daysSinceLast != null ? { days_since_last_checkin: daysSinceLast } : {}),
      ...(createdAtIso ? { created_at: createdAtIso } : {}),
    };

    // Insert and capture the new row's id so we can link pro_responses
    let { data: inserted, error } = await supabase
      .from("check_ins")
      .insert(entry)
      .select("id")
      .single();

    // ── Unique constraint violation: another tab already saved today ──────────
    if (error?.code === "23505" || error?.message?.includes("duplicate key")) {
      const dateKey = requestedDate || todayKey;
      const { data: raceRow } = await supabase
        .from("check_ins")
        .select("*")
        .eq("user_id", user.id)
        .gte("created_at", `${dateKey}T00:00:00.000Z`)
        .lte("created_at", `${dateKey}T23:59:59.999Z`)
        .order("created_at", { ascending: false })
        .limit(1);
      return {
        raceCondition: true,
        existingEntry: (raceRow?.[0] as CheckIn) ?? null,
        toast: "This check-in was already saved from another tab. We've loaded the latest version.",
      };
    }

    // ── Schema-miss fallback: strip unknown columns and retry ─────────────────
    if (error && error.message.includes("Could not find the")) {
      const fallback = { ...entry };
      for (let attempt = 0; attempt < 8; attempt++) {
        const match = /Could not find the '([^']+)' column/.exec(error.message);
        const col = match?.[1];
        if (!col || !(col in fallback)) break;
        delete fallback[col];
        const result = await supabase
          .from("check_ins")
          .insert(fallback)
          .select("id")
          .single();
        error = result.error;
        if (!error) { inserted = result.data; break; }
      }
    }

    if (error) {
      return { error: `${error.message}. If this persists, run the latest Supabase migrations.` };
    }

    const checkInId = inserted?.id ?? "";

    // Save PRO responses (silently skips if none or on error)
    if (checkInId) {
      await savePROResponses(supabase, user.id, checkInId, formData, "insert");
      // Recompute PRO scores after new responses are saved (non-blocking)
      recomputeAndSaveScores(user.id).catch(() => {});
    }

    const baselineDue = await isQuarterlyBaselineDue(user.id);
    return { success: true, checkInId, baselineDue };

  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save check-in. Please review your entries." };
  }
}

// ─── updateCheckIn ────────────────────────────────────────────────────────────

export async function updateCheckIn(id: string, formData: FormData): Promise<
  | { success: true; checkInId: string; baselineDue: boolean }
  | { error: string }
> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: "You must be logged in to update a check-in." };

    // Verify the row belongs to this user before updating
    const { data: owned } = await supabase
      .from("check_ins")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();
    if (!owned) return { error: "Check-in not found." };

    // Parse form — same validation logic, minus user_id (already in DB)
    const fields = parseFormData(formData, user.id);
    // Exclude user_id from the update payload; do NOT update created_at
    const { user_id: _uid, ...updateFields } = fields;
    void _uid;

    const update: Record<string, unknown> = { ...updateFields };

    let { error } = await supabase
      .from("check_ins")
      .update(update)
      .eq("id", id)
      .eq("user_id", user.id);

    // Schema-miss fallback for UPDATE
    if (error && error.message.includes("Could not find the")) {
      const fallback = { ...update };
      for (let attempt = 0; attempt < 8; attempt++) {
        const match = /Could not find the '([^']+)' column/.exec(error.message);
        const col = match?.[1];
        if (!col || !(col in fallback)) break;
        delete fallback[col];
        const result = await supabase
          .from("check_ins")
          .update(fallback)
          .eq("id", id)
          .eq("user_id", user.id);
        error = result.error;
        if (!error) break;
      }
    }

    if (error) {
      return { error: `${error.message}. If this persists, run the latest Supabase migrations.` };
    }

    // Upsert PRO responses (replaces previous answers for this check-in if re-answered)
    await savePROResponses(supabase, user.id, id, formData, "upsert");
    recomputeAndSaveScores(user.id).catch(() => {});

    const baselineDue = await isQuarterlyBaselineDue(user.id);
    return { success: true, checkInId: id, baselineDue };

  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update check-in. Please review your entries." };
  }
}

// ─── getProItemsForCheckIn ────────────────────────────────────────────────────

export async function getProItemsForCheckIn(): Promise<PROItem[]> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("condition")
      .eq("user_id", user.id)
      .maybeSingle();

    return selectItemsForCheckIn(user.id, profile?.condition ?? "");
  } catch {
    return [];
  }
}

// ─── saveActivityBaseline ─────────────────────────────────────────────────────

export async function saveActivityBaseline(
  data: ActivityBaselineInput
): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: "You must be logged in." };

    const { error } = await supabase.from("activity_baselines").insert({
      user_id: user.id,
      baseline_period: data.baseline_period,
      most_active_description: data.most_active_description?.trim() || null,
      could_walk_one_block: data.could_walk_one_block,
      could_climb_one_flight: data.could_climb_one_flight,
      could_carry_groceries: data.could_carry_groceries,
      could_do_housework: data.could_do_housework,
      notes: data.notes?.trim() || null,
    });

    if (error) return { error: error.message };
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save baseline." };
  }
}
