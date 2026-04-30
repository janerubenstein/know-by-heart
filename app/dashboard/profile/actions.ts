"use server";

// Server actions for the patient profile page.

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function savePersonalInfo(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const first_name  = (formData.get("first_name") as string)?.trim()  || null;
  const last_name   = (formData.get("last_name")  as string)?.trim()  || null;
  // Combine into display_name so all provider-facing views get "Jane Smith"
  const display_name = [first_name, last_name].filter(Boolean).join(" ") || null;

  const date_of_birth       = (formData.get("date_of_birth") as string)?.trim()       || null;
  const phone_number        = (formData.get("phone_number") as string)?.trim()        || null;
  const emergency_contact_name  = (formData.get("emergency_contact_name") as string)?.trim()  || null;
  const emergency_contact_phone = (formData.get("emergency_contact_phone") as string)?.trim() || null;

  // Combine ft + in into total inches; null if neither is provided
  const ftRaw = (formData.get("height_ft") as string)?.trim();
  const inRaw = (formData.get("height_in") as string)?.trim();
  const height_inches =
    ftRaw !== "" || inRaw !== ""
      ? (parseInt(ftRaw || "0", 10) * 12) + parseInt(inRaw || "0", 10)
      : null;

  const biological_sex = (formData.get("biological_sex") as string)?.trim() || null;

  const { error } = await supabase
    .from("user_profiles")
    .update({
      first_name, last_name, display_name,
      date_of_birth, phone_number,
      emergency_contact_name, emergency_contact_phone,
      height_inches, biological_sex,
    })
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/profile");
  revalidatePath("/dashboard");
}

export async function saveCondition(condition: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { error } = await supabase
    .from("user_profiles")
    .update({ condition: condition.trim() })
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/profile");
}
