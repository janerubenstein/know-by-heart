// Dashboard layout — wraps every page under /dashboard.
// Guards: unauthenticated → /login, no profile → /onboarding, provider → /provider.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Sidebar from "./Sidebar";
import Link from "next/link";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Check profile exists and account type
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("user_id, account_type")
    .eq("user_id", user.id)
    .single();

  if (!profile) redirect("/onboarding");

  // Providers who somehow land on /dashboard get redirected to their portal
  if (profile.account_type === "provider") redirect("/provider");

  // Check if the patient has already checked in today
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const { count: todayCheckInCount } = await supabase
    .from("check_ins")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", todayStart.toISOString());
  const checkedInToday = (todayCheckInCount ?? 0) > 0;

  return (
    <div className="min-h-screen md:flex">
      <Sidebar email={user.email ?? ""} checkedInToday={checkedInToday} />
      <div className="flex-1 min-w-0 bg-gray-50">
        <div className="md:hidden border-b border-gray-200 bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <Link href="/dashboard" className="text-base font-semibold text-gray-800">
              Know by Heart
            </Link>
            <div className="flex items-center gap-3 text-sm">
              <Link href="/dashboard/checkin" className="text-rose-600 font-medium">Check-in</Link>
              <Link href="/dashboard/health" className="text-gray-600">My Health</Link>
              <Link href="/dashboard/messages" className="text-gray-600">Messages</Link>
            </div>
          </div>
        </div>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-10">{children}</main>
      </div>
    </div>
  );
}
