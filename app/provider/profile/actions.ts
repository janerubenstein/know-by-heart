"use server";

// Server actions for the provider profile page.

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function saveDisplayName(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const full_name = (formData.get("full_name") as string)?.trim();
  if (!full_name) throw new Error("Name cannot be empty");

  const { error } = await supabase
    .from("provider_profiles")
    .update({ full_name })
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/provider/profile");
}
