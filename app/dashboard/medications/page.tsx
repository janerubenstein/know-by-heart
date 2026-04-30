// Medication management page at /dashboard/medications.
// Shows active and discontinued medications; supports add/edit/discontinue.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { MedicationEntry, UserProfile } from "@/lib/types";
import MedicationManager from "./MedicationManager";

export default async function MedicationsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("medications, created_at")
    .eq("user_id", user.id)
    .single();

  const medications = (profile?.medications as MedicationEntry[]) ?? [];

  // Find most recent update: latest added_date or discontinued_date across all meds
  const dates = medications.flatMap((m) =>
    [m.added_date, m.discontinued_date].filter(Boolean) as string[]
  );
  const lastUpdated = dates.length > 0 ? dates.sort().at(-1)! : null;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-base font-semibold text-gray-900">Medications</h1>
          <p className="mt-1 text-gray-500">
            Your current medication list. Keep this up to date so your check-ins and reports stay accurate.
          </p>
        </div>
        {lastUpdated && (
          <p className="text-sm text-gray-400 mt-1 shrink-0">
            Last updated{" "}
            {new Date(lastUpdated).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
          </p>
        )}
      </div>

      <MedicationManager medications={medications} />
    </div>
  );
}
