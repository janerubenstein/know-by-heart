// Appointments page at /dashboard/appointments.
// Shows the appointment log form and past appointments history.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Appointment } from "@/lib/types";
import AppointmentForm from "./AppointmentForm";
import AppointmentList from "./AppointmentList";

export default async function AppointmentsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: appointments } = await supabase
    .from("appointments")
    .select("*")
    .eq("user_id", user.id)
    .order("appointment_date", { ascending: false });

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-base font-semibold text-gray-900">Appointments</h1>
        <p className="mt-1 text-gray-500">
          Log what happened at your medical visits. This information will be included in your AI reports.
        </p>
      </div>

      {/* Log form */}
      <section>
        <h2 className="text-base font-semibold uppercase tracking-wide text-gray-400 mb-4">
          Log an appointment
        </h2>
        <AppointmentForm />
      </section>

      {/* History */}
      <section>
        <h2 className="text-base font-semibold uppercase tracking-wide text-gray-400 mb-4">
          Past appointments
          {appointments && appointments.length > 0 && (
            <span className="ml-2 normal-case font-normal text-gray-400">
              ({appointments.length})
            </span>
          )}
        </h2>

        {appointments && appointments.length > 0 ? (
          <AppointmentList appointments={appointments as Appointment[]} />
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
            <p className="text-base text-gray-400">No appointments logged yet.</p>
            <p className="text-sm text-gray-400 mt-1">
              Use the form above to record your first visit.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
