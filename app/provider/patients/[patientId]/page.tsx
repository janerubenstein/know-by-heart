// /provider/patients/[patientId] → redirect to the Patient tab (default view).
// The layout at this segment handles auth + connection verification.

import { redirect } from "next/navigation";

export default async function PatientIndexPage({
  params,
}: {
  params: Promise<{ patientId: string }>;
}) {
  const { patientId } = await params;
  redirect(`/provider/patients/${patientId}/patient`);
}
