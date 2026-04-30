// Provider home at /provider.
// Lists all patients connected to this provider with last check-in and 7-day averages.

import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { CheckIn } from "@/lib/types";

// Compute averages from a list of check-in values (ignoring nulls)
function avg(nums: (number | null)[]): number | null {
  const valid = nums.filter((n): n is number => n != null);
  if (valid.length === 0) return null;
  return Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10;
}

// Resolve display name: display_name → first_name → email prefix → fallback
function patientName(
  displayName: string | null | undefined,
  firstName: string | null | undefined,
  email: string | null | undefined,
): string {
  if (displayName) return displayName;
  if (firstName) return firstName;
  if (email) return email.split("@")[0];
  return "Unknown patient";
}

function riskBand(score: number): "high" | "medium" | "low" {
  if (score >= 7) return "high";
  if (score >= 4) return "medium";
  return "low";
}

export default async function ProviderHomePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  // Fetch active patient connections
  const { data: connections } = await supabase
    .from("patient_provider_connections")
    .select("patient_user_id")
    .eq("provider_user_id", user.id)
    .eq("status", "active");

  const patientIds = (connections ?? []).map((c) => c.patient_user_id);

  // Fetch patient profiles (including display_name for name resolution)
  const patientProfiles: Record<string, { condition: string; displayName: string | null; firstName: string | null }> = {};
  const patientEmails: Record<string, string | null> = {};
  if (patientIds.length > 0) {
    const { data: profiles } = await supabase
      .from("user_profiles")
      .select("user_id, condition, display_name, first_name")
      .in("user_id", patientIds);
    for (const p of profiles ?? []) {
      patientProfiles[p.user_id] = {
        condition: p.condition,
        displayName: p.display_name ?? null,
        firstName: p.first_name ?? null,
      };
    }

    // Fetch emails via service client for patients without display_name or first_name
    const needsEmail = patientIds.filter(
      (id) => !patientProfiles[id]?.displayName && !patientProfiles[id]?.firstName
    );
    if (needsEmail.length > 0) {
      try {
        const serviceClient = createServiceClient();
        const emailResults = await Promise.all(
          needsEmail.map((id) => serviceClient.auth.admin.getUserById(id))
        );
        for (let i = 0; i < needsEmail.length; i++) {
          patientEmails[needsEmail[i]] = emailResults[i].data.user?.email ?? null;
        }
      } catch {
        // Email lookup is best-effort; name will fall back to "Unknown patient"
      }
    }
  }

  // Fetch recent check-ins (last 7 days) for all patients
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const recentCheckIns: Record<string, CheckIn[]> = {};
  if (patientIds.length > 0) {
    const { data: checkIns } = await supabase
      .from("check_ins")
      .select("user_id, energy_level, stress_level, sleep_hours, created_at")
      .in("user_id", patientIds)
      .gte("created_at", sevenDaysAgo.toISOString())
      .order("created_at", { ascending: false });

    for (const entry of checkIns ?? []) {
      if (!recentCheckIns[entry.user_id]) recentCheckIns[entry.user_id] = [];
      recentCheckIns[entry.user_id].push(entry as unknown as CheckIn);
    }
  }

  // Build per-patient summary cards
  const patients = patientIds.map((pid) => {
    const entries = recentCheckIns[pid] ?? [];
    const lastCheckIn = entries[0]?.created_at ?? null;
    const latest = entries[0];
    let riskScore = 0;
    if (entries.length === 0) riskScore += 4;
    if (latest?.stress_level != null && latest.stress_level >= 8) riskScore += 2;
    if (latest?.energy_level != null && latest.energy_level <= 3) riskScore += 2;
    if (latest?.sleep_hours != null && latest.sleep_hours < 4) riskScore += 1;
    const lastCheckInMs = lastCheckIn ? new Date(lastCheckIn).getTime() : 0;
    if (lastCheckInMs > 0) {
      const daysSince = (Date.now() - lastCheckInMs) / (1000 * 60 * 60 * 24);
      if (daysSince >= 4) riskScore += 2;
    }

    return {
      id: pid,
      name: patientName(patientProfiles[pid]?.displayName, patientProfiles[pid]?.firstName, patientEmails[pid]),
      condition: patientProfiles[pid]?.condition ?? "Unknown condition",
      lastCheckIn,
      avgEnergy: avg(entries.map((e) => e.energy_level)),
      avgStress: avg(entries.map((e) => e.stress_level)),
      avgSleep: avg(entries.map((e) => e.sleep_hours)),
      recentCount: entries.length,
      riskScore,
      risk: riskBand(riskScore),
    };
  });
  patients.sort((a, b) => b.riskScore - a.riskScore);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-base font-semibold text-gray-900">Your Patients</h1>
        <p className="mt-1 text-gray-500">
          {patients.length === 0
            ? "No connected patients yet. Share your invite code so patients can connect."
            : `${patients.length} connected patient${patients.length !== 1 ? "s" : ""}`}
        </p>
      </div>

      {patients.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-12 text-center">
          <p className="text-gray-400 text-base">No patients connected yet.</p>
          <p className="text-sm text-gray-400 mt-1">
            Share your invite code from{" "}
            <Link href="/provider/profile" className="text-rose-600 hover:underline">
              My Profile
            </Link>{" "}
            with patients so they can connect to you.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {patients.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4"
            >
              {/* Header */}
              <div>
                <p className="font-semibold text-gray-900">{p.name}</p>
                <p className="text-base text-gray-500 mt-0.5">{p.condition}</p>
              </div>
              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium ${
                p.risk === "high"
                  ? "bg-red-50 text-red-700"
                  : p.risk === "medium"
                  ? "bg-amber-50 text-amber-700"
                  : "bg-emerald-50 text-emerald-700"
              }`}>
                {p.risk === "high" ? "Needs attention" : p.risk === "medium" ? "Watch" : "Stable"}
              </span>

              {/* 7-day badges */}
              <div className="flex flex-wrap gap-2">
                {p.avgEnergy != null && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-sm text-amber-700">
                    Energy {p.avgEnergy}/10 avg
                  </span>
                )}
                {p.avgStress != null && (
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-sm text-rose-700">
                    Stress {p.avgStress}/10 avg
                  </span>
                )}
                {p.avgSleep != null && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-sm text-blue-700">
                    Sleep {p.avgSleep}h avg
                  </span>
                )}
                {p.recentCount === 0 && (
                  <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-sm text-gray-500">
                    No check-ins in 7 days
                  </span>
                )}
                {p.riskScore > 0 && (
                  <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-sm text-gray-600">
                    Triage score {p.riskScore}
                  </span>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-400">
                  {p.lastCheckIn
                    ? `Last check-in ${new Date(p.lastCheckIn).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}`
                    : "No check-ins yet"}
                </p>
                <Link
                  href={`/provider/patients/${p.id}`}
                  className="rounded-lg bg-rose-500 px-4 py-3 text-lg font-medium text-white hover:bg-rose-600 transition-colors"
                >
                  View
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
