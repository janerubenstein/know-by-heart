// Patient-level layout at /provider/patients/[patientId]/
//
// Responsibilities:
//   1. Verify the provider has an active connection to this patient.
//      If not, redirect to /provider.
//   2. Fetch the patient's display name for the sticky header.
//   3. Render the sticky header (patient name + 3 tab links) above all
//      child pages (patient / analytics / calendar).
//
// The sticky header works within the provider portal layout's <main> area.
// Negative side margins cancel the parent's padding so the header spans
// the full column width.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import PatientTabNav from "./PatientTabNav";

export default async function PatientLayout({
  params,
  children,
}: {
  params: Promise<{ patientId: string }>;
  children: React.ReactNode;
}) {
  const { patientId } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Connection guard — shared across all three tab pages
  const { data: connection } = await supabase
    .from("patient_provider_connections")
    .select("id")
    .eq("provider_user_id", user.id)
    .eq("patient_user_id", patientId)
    .eq("status", "active")
    .single();

  if (!connection) redirect("/provider");

  // Minimal profile fetch — just enough for the header name
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("display_name, first_name")
    .eq("user_id", patientId)
    .single();

  const name = profile?.display_name || profile?.first_name || "Patient";

  return (
    <>
      {/* Sticky patient header
          -mx-4 sm:-mx-6 matches the parent <main>'s px-4 sm:px-6 so the header
          spans edge-to-edge within the content column. The inner px-4 sm:px-6
          adds the padding back for the content inside the header. */}
      <div className="sticky top-0 z-10 bg-white border-b border-gray-100 shadow-sm -mx-4 sm:-mx-6 px-4 sm:px-6 py-4 mb-6">
        <PatientTabNav patientId={patientId} patientName={name} />
      </div>

      {children}
    </>
  );
}
