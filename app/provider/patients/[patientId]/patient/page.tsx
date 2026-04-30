// Patient tab at /provider/patients/[patientId]/patient
//
// The "at-a-glance" view for a doctor opening a patient record.
// Shows: patient summary card, messages thread, private notes, medications.
//
// Auth + connection are verified by the parent layout.tsx, so this page
// only needs to fetch the data it renders.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { sendMessage, markThreadRead } from "@/app/provider/messages/actions";
import { makeThreadId } from "@/lib/utils";
import type { CheckIn, Message, MedicationEntry } from "@/lib/types";
import PatientTabClient from "./PatientTabClient";

export default async function PatientTabPage({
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

  // Full profile: clinical fields + personal info
  const { data: profile } = await supabase
    .from("user_profiles")
    .select(
      "display_name, first_name, condition, has_pacemaker, medications, date_of_birth, phone_number, emergency_contact_name, emergency_contact_phone"
    )
    .eq("user_id", patientId)
    .single();

  // Resolve full name — try display_name, first_name, then email via service client
  let patientEmail: string | null = null;
  if (!profile?.display_name && !profile?.first_name) {
    try {
      const svc = createServiceClient();
      const { data } = await svc.auth.admin.getUserById(patientId);
      patientEmail = data.user?.email ?? null;
    } catch {
      // best-effort
    }
  }
  const resolvedName =
    profile?.display_name ||
    profile?.first_name ||
    (patientEmail ? patientEmail.split("@")[0] : "Patient");

  // Connection row for connected_at
  const { data: connection } = await supabase
    .from("patient_provider_connections")
    .select("connected_at")
    .eq("provider_user_id", user.id)
    .eq("patient_user_id", patientId)
    .eq("status", "active")
    .single();

  // Most recent check-in (for "last check-in X days ago")
  const { data: lastCheckInRows } = await supabase
    .from("check_ins")
    .select("created_at")
    .eq("user_id", patientId)
    .order("created_at", { ascending: false })
    .limit(1);
  const lastCheckIn = (lastCheckInRows ?? [])[0] as Pick<CheckIn, "created_at"> | undefined;

  // Message thread — mark unread from patient as read, then fetch all
  const threadId = makeThreadId(user.id, patientId);
  await markThreadRead(threadId);
  const { data: messages } = await supabase
    .from("messages")
    .select("*")
    .eq("thread_id", threadId)
    .order("sent_at", { ascending: true });

  // Provider private notes
  const { data: noteRecord } = await supabase
    .from("provider_notes")
    .select("note")
    .eq("provider_user_id", user.id)
    .eq("patient_user_id", patientId)
    .single();

  // Server action: send a message and revalidate this page
  async function handleSendMessage(content: string) {
    "use server";
    const result = await sendMessage(patientId, content);
    if (!result.error) {
      revalidatePath(`/provider/patients/${patientId}/patient`);
    }
    return result;
  }

  return (
    <PatientTabClient
      patientId={patientId}
      patientName={resolvedName}
      profile={{
        condition: profile?.condition ?? null,
        has_pacemaker: profile?.has_pacemaker ?? false,
        date_of_birth: profile?.date_of_birth ?? null,
        phone_number: profile?.phone_number ?? null,
        emergency_contact_name: profile?.emergency_contact_name ?? null,
        emergency_contact_phone: profile?.emergency_contact_phone ?? null,
        medications: (profile?.medications ?? []) as MedicationEntry[],
      }}
      connectedSince={connection?.connected_at ?? null}
      lastCheckInAt={lastCheckIn?.created_at ?? null}
      messages={(messages ?? []) as Message[]}
      currentUserId={user.id}
      initialNote={noteRecord?.note ?? ""}
      onSend={handleSendMessage}
    />
  );
}
