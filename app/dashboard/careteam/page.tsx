// Care Team page at /dashboard/careteam.
// Shows connected providers and a form to connect via invite code.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ProviderProfile } from "@/lib/types";
import CareTeamManager from "./CareTeamManager";

export default async function CareTeamPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Get active connections with provider profile data
  const { data: connections } = await supabase
    .from("patient_provider_connections")
    .select("provider_user_id, connected_at")
    .eq("patient_user_id", user.id)
    .eq("status", "active");

  const providerIds = (connections ?? []).map((c) => c.provider_user_id);

  const connectedAtMap: Record<string, string> = {};
  for (const c of connections ?? []) {
    connectedAtMap[c.provider_user_id] = c.connected_at;
  }

  let providers: (ProviderProfile & { connected_at: string })[] = [];
  if (providerIds.length > 0) {
    const { data: profiles } = await supabase
      .from("provider_profiles")
      .select("*")
      .in("user_id", providerIds);

    providers = (profiles ?? []).map((p) => ({
      ...p,
      connected_at: connectedAtMap[p.user_id] ?? "",
    })) as (ProviderProfile & { connected_at: string })[];
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-base font-semibold text-gray-900">My Care Team</h1>
        <p className="mt-1 text-gray-500">
          Connect to your doctors and care providers. They can view your check-ins, trends, and
          AI reports.
        </p>
      </div>

      <CareTeamManager providers={providers} />
    </div>
  );
}
