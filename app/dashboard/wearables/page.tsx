// Wearables page at /dashboard/wearables.
// Fetches the most recent wearable data rows server-side,
// then renders the WearableImporter client component.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { WearableRow } from "@/lib/types";
import WearableImporter from "./WearableImporter";

export default async function WearablesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Fetch the 30 most recent wearable rows for the table preview.
  const { data: recentData } = await supabase
    .from("wearable_data")
    .select("*")
    .eq("user_id", user.id)
    .order("date", { ascending: false })
    .limit(30);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-base font-semibold text-gray-900">Import Wearable Data</h1>
        <p className="mt-1 text-gray-500">
          Upload CSV files exported from Apple Health to automatically include your wearable
          data in trends and reports.
        </p>
      </div>

      <WearableImporter recentData={(recentData ?? []) as WearableRow[]} />
    </div>
  );
}
