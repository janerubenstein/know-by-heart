// Custom Analysis page at /dashboard/analysis.
// Server component: auth check + wearable presence check.
// Passes userId and hasWearables to the interactive client component.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AnalysisClient from "./AnalysisClient";

export default async function AnalysisPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Quick existence check — wearable metrics only appear if the user has data.
  // count: exact on a complex view can return null in PostgREST, so use maybeSingle() instead.
  const { data: wearableSample } = await supabase
    .from("wearable_data_resolved")
    .select("date")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  const hasWearables = wearableSample != null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-base font-semibold text-gray-900">Custom Analysis</h1>
        <p className="mt-1 text-gray-500">
          Explore how your health metrics relate to each other.
        </p>
      </div>

      <AnalysisClient userId={user.id} hasWearables={hasWearables} />
    </div>
  );
}
