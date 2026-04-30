// Onboarding page at /onboarding.
// New users land here after signup before reaching the dashboard.
// If a profile already exists (returning user), redirect straight to /dashboard.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import OnboardingForm from "./OnboardingForm";

export default async function OnboardingPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // If profile exists, onboarding is already done
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("user_id")
    .eq("user_id", user.id)
    .single();

  if (profile) redirect("/dashboard");

  return (
    <main className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="mb-8 text-center">
          <p className="text-base font-medium text-rose-500 mb-2">Know by Heart</p>
          <h1 className="text-base font-semibold text-gray-900">
            Let&apos;s set up your profile
          </h1>
          <p className="mt-2 text-base text-gray-500">
            This helps us personalize your check-ins and reports for your specific condition.
            It only takes a minute.
          </p>
        </div>

        <OnboardingForm />
      </div>
    </main>
  );
}
