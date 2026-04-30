// Provider onboarding page at /onboarding/provider.
// Shown to new providers after signup; redirects to /provider on completion.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProviderOnboardingForm from "./ProviderOnboardingForm";

export default async function ProviderOnboardingPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // If already onboarded as a provider, send them to the provider dashboard
  const { data: existing } = await supabase
    .from("provider_profiles")
    .select("user_id")
    .eq("user_id", user.id)
    .single();

  if (existing) redirect("/provider");

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8 bg-gray-50">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center">
          <p className="text-base font-medium text-rose-600 uppercase tracking-wide">Know by Heart</p>
          <h1 className="text-base font-semibold text-gray-900 mt-1">Welcome, provider</h1>
          <p className="text-base text-gray-500 mt-1">
            Tell us a bit about yourself so patients can find and connect with you.
          </p>
        </div>
        <ProviderOnboardingForm />
      </div>
    </main>
  );
}
