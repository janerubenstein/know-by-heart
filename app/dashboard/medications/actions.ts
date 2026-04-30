"use server";

// Server actions for the medication management page.
// All operations replace the entire medications JSONB array atomically.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { MedicationEntry } from "@/lib/types";

async function getMedications(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<MedicationEntry[]> {
  const { data } = await supabase
    .from("user_profiles")
    .select("medications")
    .eq("user_id", userId)
    .single();
  return (data?.medications as MedicationEntry[]) ?? [];
}

async function saveMedications(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, medications: MedicationEntry[]) {
  return supabase
    .from("user_profiles")
    .update({ medications })
    .eq("user_id", userId);
}

export async function addMedication(med: Omit<MedicationEntry, "added_date" | "active" | "discontinued_date">) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const existing = await getMedications(supabase, user.id);
  const newEntry: MedicationEntry = {
    ...med,
    active: true,
    added_date: new Date().toISOString().split("T")[0],
    discontinued_date: null,
  };

  const { error } = await saveMedications(supabase, user.id, [...existing, newEntry]);
  if (error) return { error: error.message };

  revalidatePath("/dashboard/medications");
}

export async function updateMedication(name: string, updates: { dose: string; frequency: string }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const existing = await getMedications(supabase, user.id);
  const updated = existing.map((m) =>
    m.name === name ? { ...m, dose: updates.dose, frequency: updates.frequency } : m
  );

  const { error } = await saveMedications(supabase, user.id, updated);
  if (error) return { error: error.message };

  revalidatePath("/dashboard/medications");
}

export async function discontinueMedication(name: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const existing = await getMedications(supabase, user.id);
  const updated = existing.map((m) =>
    m.name === name
      ? { ...m, active: false, discontinued_date: new Date().toISOString().split("T")[0] }
      : m
  );

  const { error } = await saveMedications(supabase, user.id, updated);
  if (error) return { error: error.message };

  revalidatePath("/dashboard/medications");
}

export async function reactivateMedication(name: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const existing = await getMedications(supabase, user.id);
  const updated = existing.map((m) =>
    m.name === name ? { ...m, active: true, discontinued_date: null } : m
  );

  const { error } = await saveMedications(supabase, user.id, updated);
  if (error) return { error: error.message };

  revalidatePath("/dashboard/medications");
}
