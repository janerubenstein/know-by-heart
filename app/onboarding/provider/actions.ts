"use server";

// Server actions for provider onboarding.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ProviderSpecialty } from "@/lib/types";

// Generates a random 6-character alphanumeric code (A-Z, 0-9).
function randomCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  return Array.from({ length: 6 }, () =>
    chars[Math.floor(Math.random() * chars.length)]
  ).join("");
}

export async function saveProviderProfile(data: {
  full_name: string;
  specialty: ProviderSpecialty;
  practice_name: string;
  npi_number: string;
}): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const npi = data.npi_number.trim();
  if (!/^\d{10}$/.test(npi)) {
    return { error: "Please enter a valid 10-digit NPI number." };
  }

  // Generate a unique invite code (retry up to 5 times on collision)
  let invite_code = "";
  for (let i = 0; i < 5; i++) {
    const candidate = randomCode();
    const { data: existing } = await supabase
      .from("provider_profiles")
      .select("invite_code")
      .eq("invite_code", candidate)
      .maybeSingle();
    if (!existing) { invite_code = candidate; break; }
  }
  if (!invite_code) return { error: "Could not generate a unique invite code. Please try again." };

  // Insert provider profile
  const { error: profileError } = await supabase.from("provider_profiles").insert({
    user_id: user.id,
    full_name: data.full_name.trim(),
    specialty: data.specialty,
    practice_name: data.practice_name.trim() || null,
    npi_number: npi,
    verification_status: "pending",
    invite_code,
  });

  if (profileError) return { error: profileError.message };

  // Insert a user_profiles record with account_type = 'provider'
  // This minimal record allows the dashboard layout guard to correctly redirect providers.
  const { error: upError } = await supabase.from("user_profiles").upsert({
    user_id: user.id,
    account_type: "provider",
    condition: "",
    medications: [],
    has_pacemaker: false,
  }, { onConflict: "user_id" });

  if (upError) return { error: upError.message };

  redirect("/provider");
}
