// Provider portal layout — wraps every page under /provider.
// Guards: unauthenticated → /login, no provider profile → /onboarding/provider.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProviderSidebar from "./ProviderSidebar";
import Link from "next/link";

export default async function ProviderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Check provider onboarding is complete
  const { data: providerProfile } = await supabase
    .from("provider_profiles")
    .select("full_name")
    .eq("user_id", user.id)
    .single();

  if (!providerProfile) redirect("/onboarding/provider");

  return (
    <div className="min-h-screen md:flex">
      <ProviderSidebar name={providerProfile.full_name} />
      <div className="flex-1 min-w-0 bg-gray-50">
        <div className="md:hidden border-b border-gray-200 bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <Link href="/provider" className="text-base font-semibold text-gray-800">
              Provider Portal
            </Link>
            <div className="flex items-center gap-3 text-sm">
              <Link href="/provider" className="text-rose-600">Patients</Link>
              <Link href="/provider/messages" className="text-gray-600">Messages</Link>
              <Link href="/provider/profile" className="text-gray-600">Profile</Link>
            </div>
          </div>
        </div>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-10">{children}</main>
      </div>
    </div>
  );
}
