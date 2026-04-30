// Patient profile page at /dashboard/profile.
// Four tabs: Personal Info | Health Profile | Appointments | Wearables.
// Active tab is driven by the ?tab= query param for deep-linking.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { UserProfile, MedicationEntry, Appointment, WearableRow } from "@/lib/types";
import ProfileClient, { type ProfileTab } from "./ProfileClient";

const VALID_TABS: ProfileTab[] = ["personal", "health", "appointments", "wearables"];

export default async function PatientProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Resolve active tab from query param (defaults to "personal")
  const params = await searchParams;
  const rawTab = params.tab ?? "";
  const activeTab: ProfileTab = (VALID_TABS.includes(rawTab as ProfileTab) ? rawTab : "personal") as ProfileTab;

  // Fetch all data in parallel — each tab needs a different subset,
  // but parallel fetches are cheap and keep the server component simple.
  const [{ data: profileData }, { data: appointments }, { data: recentWearable }] =
    await Promise.all([
      supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", user.id)
        .single(),
      supabase
        .from("appointments")
        .select("*")
        .eq("user_id", user.id)
        .order("appointment_date", { ascending: false }),
      supabase
        .from("wearable_data")
        .select("*")
        .eq("user_id", user.id)
        .order("date", { ascending: false })
        .limit(30),
    ]);

  if (!profileData) redirect("/onboarding");

  const profile = profileData as UserProfile;
  const medications = (profile.medications ?? []) as MedicationEntry[];
  const memberSince = new Date(profile.created_at).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <ProfileClient
      profile={profile}
      userEmail={user.email ?? ""}
      memberSince={memberSince}
      medications={medications}
      appointments={(appointments ?? []) as Appointment[]}
      recentWearable={(recentWearable ?? []) as WearableRow[]}
      activeTab={activeTab}
    />
  );
}
