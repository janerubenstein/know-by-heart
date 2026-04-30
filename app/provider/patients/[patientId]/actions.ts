"use server";

// Server actions for the provider patient detail view.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function saveProviderNote(
  patientUserId: string,
  note: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const { error } = await supabase.from("provider_notes").upsert(
    {
      provider_user_id: user.id,
      patient_user_id: patientUserId,
      note,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "provider_user_id,patient_user_id" }
  );

  if (error) return { error: error.message };

  revalidatePath(`/provider/patients/${patientUserId}`);
  return {};
}

// Appends a timestamped entry to the provider's existing note for this patient.
// Prepends rather than appends so the most recent notes appear first.
export async function appendProviderNote(
  patientUserId: string,
  entry: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  // Fetch the current note (may not exist yet)
  const { data: existing } = await supabase
    .from("provider_notes")
    .select("note")
    .eq("provider_user_id", user.id)
    .eq("patient_user_id", patientUserId)
    .single();

  const timestamp = new Date().toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
  const newEntry = `[${timestamp}] ${entry.trim()}`;
  const updatedNote = existing?.note
    ? `${newEntry}\n\n${existing.note}`
    : newEntry;

  const { error } = await supabase.from("provider_notes").upsert(
    {
      provider_user_id: user.id,
      patient_user_id: patientUserId,
      note: updatedNote,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "provider_user_id,patient_user_id" }
  );

  if (error) return { error: error.message };

  revalidatePath(`/provider/patients/${patientUserId}`);
  return {};
}
