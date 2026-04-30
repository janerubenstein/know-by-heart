// Calendar tab at /provider/patients/[patientId]/calendar
//
// Read-only monthly calendar showing check-in days and wearable data.
// Auth + connection are verified by the parent layout.tsx.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import CalendarView from "@/components/CalendarView";

export default async function ProviderCalendarPage({
  params,
}: {
  params: Promise<{ patientId: string }>;
}) {
  const { patientId } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-gray-400">
          Patient's adherence calendar
        </p>
        <p className="mt-1 text-base text-gray-500">
          Click any day to see check-in details and wearable data.
        </p>
      </div>
      <CalendarView userId={patientId} readonly />
    </div>
  );
}
