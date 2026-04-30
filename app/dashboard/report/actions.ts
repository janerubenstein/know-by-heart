"use server";

// Report sharing server action.

import { createClient } from "@/lib/supabase/server";
import { makeThreadId } from "@/lib/utils";

export async function shareReportWithCareTeam(): Promise<{
  count?: number;
  error?: string;
}> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  // Fetch connected providers
  const { data: connections } = await supabase
    .from("patient_provider_connections")
    .select("provider_user_id")
    .eq("patient_user_id", user.id)
    .eq("status", "active");

  if (!connections || connections.length === 0) {
    return { count: 0 };
  }

  const providerIds = connections.map((c) => c.provider_user_id);

  // Build a display identifier for this patient (last 4 of UUID)
  const patientLabel = `Patient ···${user.id.slice(-4)}`;

  const messageContent = `${patientLabel} has shared a new health report with you. View it in their patient profile.`;

  // Send a message to each connected provider
  let sent = 0;
  for (const providerId of providerIds) {
    const thread_id = makeThreadId(user.id, providerId);
    const { error } = await supabase.from("messages").insert({
      sender_user_id: user.id,
      recipient_user_id: providerId,
      content: messageContent,
      thread_id,
    });
    if (!error) sent++;
  }

  return { count: sent };
}
