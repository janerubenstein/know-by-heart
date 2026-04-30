"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { MedicationEntry, ActivityBaselineInput } from "@/lib/types";

export async function saveProfile(data: {
  first_name: string;
  last_name: string;
  condition: string;
  medications: MedicationEntry[];
  has_pacemaker: boolean;
  baseline?: ActivityBaselineInput;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "You must be logged in." };

  const display_name = [data.first_name, data.last_name].filter(Boolean).join(" ") || null;

  const { error } = await supabase.from("user_profiles").insert({
    user_id: user.id,
    first_name: data.first_name || null,
    last_name: data.last_name || null,
    display_name,
    condition: data.condition,
    medications: data.medications,
    has_pacemaker: data.has_pacemaker,
  });

  if (error) return { error: error.message };

  // Optionally save the activity baseline captured in the last onboarding step.
  // A DB error here is non-fatal — the profile is already saved.
  if (data.baseline) {
    await supabase.from("activity_baselines").insert({
      user_id: user.id,
      baseline_period: data.baseline.baseline_period,
      most_active_description: data.baseline.most_active_description?.trim() || null,
      could_walk_one_block: data.baseline.could_walk_one_block,
      could_climb_one_flight: data.baseline.could_climb_one_flight,
      could_carry_groceries: data.baseline.could_carry_groceries,
      could_do_housework: data.baseline.could_do_housework,
      notes: data.baseline.notes?.trim() || null,
    });
  }

  redirect("/dashboard");
}
