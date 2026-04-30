// Provider profile page at /provider/profile.
// Shows invite code (the code patients enter to connect) and provider details.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import CopyInviteCode from "./CopyInviteCode";
import EditDisplayName from "./EditDisplayName";

export default async function ProviderProfilePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("provider_profiles")
    .select("*")
    .eq("user_id", user.id)
    .single();

  if (!profile) redirect("/onboarding/provider");

  const verificationLabel: Record<string, string> = {
    verified: "Verified provider",
    pending: "Verification pending",
    unverified: "Unverified",
  };
  const verificationTone: Record<string, string> = {
    verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    unverified: "bg-gray-50 text-gray-700 border-gray-200",
  };

  return (
    <div className="space-y-8 max-w-xl">
      <div>
        <h1 className="text-base font-semibold text-gray-900">My Profile</h1>
        <p className="mt-1 text-gray-500">
          Share your invite code with patients so they can connect to you.
        </p>
      </div>

      {/* Invite code */}
      <div className="rounded-2xl border border-rose-100 bg-rose-50 p-6 space-y-3">
        <p className="text-base font-semibold text-rose-700 uppercase tracking-wide">
          Your invite code
        </p>
        <p className="text-xl font-mono font-bold text-rose-600 tracking-widest">
          {profile.invite_code}
        </p>
        <CopyInviteCode code={profile.invite_code} />
        <p className="text-sm text-rose-600">
          Give this code to your patients. They enter it on their Care Team page to connect with you.
        </p>
      </div>

      {/* Profile details */}
      <div className="rounded-2xl border border-gray-100 bg-white p-6 space-y-4 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-700">Profile details</h2>
        <div className={`inline-flex items-center rounded-full border px-4 py-1 text-sm font-medium ${verificationTone[profile.verification_status] ?? verificationTone.unverified}`}>
          {verificationLabel[profile.verification_status] ?? verificationLabel.unverified}
        </div>
        <dl className="space-y-3">
          <div>
            <dt className="text-base font-medium uppercase tracking-wide text-gray-400 mb-1.5">Name</dt>
            <dd><EditDisplayName name={profile.full_name} /></dd>
          </div>
          <div>
            <dt className="text-base font-medium uppercase tracking-wide text-gray-400">Specialty</dt>
            <dd className="mt-0.5 text-lg text-gray-800">{profile.specialty}</dd>
          </div>
          {profile.practice_name && (
            <div>
              <dt className="text-base font-medium uppercase tracking-wide text-gray-400">Practice</dt>
              <dd className="mt-0.5 text-lg text-gray-800">{profile.practice_name}</dd>
            </div>
          )}
          {profile.npi_number && (
            <div>
              <dt className="text-base font-medium uppercase tracking-wide text-gray-400">NPI</dt>
              <dd className="mt-0.5 text-lg text-gray-800 font-mono">{profile.npi_number}</dd>
            </div>
          )}
          {profile.verified_at && (
            <div>
              <dt className="text-base font-medium uppercase tracking-wide text-gray-400">Verified on</dt>
              <dd className="mt-0.5 text-lg text-gray-800">
                {new Date(profile.verified_at).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}
