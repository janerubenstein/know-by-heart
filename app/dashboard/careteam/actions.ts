"use server";

// Care team server actions for patients.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

export async function connectToProvider(
  inviteCode: string
): Promise<{ error?: string; providerName?: string; verificationStatus?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const code = inviteCode.trim().toUpperCase();
  console.log("[connectToProvider] looking up invite code:", JSON.stringify(code), "length:", code.length);
  if (code.length !== 6) return { error: "Invite codes are 6 characters long." };

  // Always use the service-role client so RLS never blocks the lookup.
  // The invite_code is a secret the provider explicitly shares, and the
  // service key is required (will throw clearly if missing from .env.local).
  const serviceClient = createServiceClient();
  const { data: provider, error: lookupError } = await serviceClient
    .from("provider_profiles")
    .select("user_id, full_name, verification_status")
    .eq("invite_code", code)
    .maybeSingle();

  console.log("[connectToProvider] lookup result — found:", !!provider, "error:", lookupError?.message ?? null);

  if (lookupError) {
    console.error("[connectToProvider] DB error:", lookupError);
    return { error: "Something went wrong looking up that code. Please try again." };
  }
  if (!provider) return { error: "No provider found with that invite code. Please check and try again." };

  // Prevent self-connection
  if (provider.user_id === user.id) return { error: "You cannot connect to yourself." };

  // Upsert connection (re-activate if previously disconnected)
  const { error } = await supabase
    .from("patient_provider_connections")
    .upsert(
      {
        patient_user_id: user.id,
        provider_user_id: provider.user_id,
        status: "active",
        connected_at: new Date().toISOString(),
      },
      { onConflict: "patient_user_id,provider_user_id" }
    );

  if (error) return { error: error.message };

  revalidatePath("/dashboard/careteam");
  revalidatePath("/dashboard/messages");
  return { providerName: provider.full_name, verificationStatus: provider.verification_status };
}

export async function disconnectFromProvider(
  providerUserId: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const { error } = await supabase
    .from("patient_provider_connections")
    .update({ status: "inactive" })
    .eq("patient_user_id", user.id)
    .eq("provider_user_id", providerUserId);

  if (error) return { error: error.message };

  revalidatePath("/dashboard/careteam");
  revalidatePath("/dashboard/messages");
  return {};
}
