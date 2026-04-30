"use client";

// ProfileClient — four-tab shell for /dashboard/profile.
// Tabs: Personal Info | Health Profile | Appointments | Wearables
// Tab state lives in the URL (?tab=...) for deep-linking and back-button support.

import { useRouter } from "next/navigation";
import PersonalInfoForm from "./PersonalInfoForm";
import ConditionEditor from "./ConditionEditor";
import MedicationManager from "@/app/dashboard/medications/MedicationManager";
import AppointmentForm from "@/app/dashboard/appointments/AppointmentForm";
import AppointmentList from "@/app/dashboard/appointments/AppointmentList";
import WearableImporter from "@/app/dashboard/wearables/WearableImporter";
import type { UserProfile, MedicationEntry, Appointment, WearableRow } from "@/lib/types";

export type ProfileTab = "personal" | "health" | "appointments" | "wearables";

const TABS: { id: ProfileTab; label: string }[] = [
  { id: "personal",     label: "Personal Info"  },
  { id: "health",       label: "Health Profile" },
  { id: "appointments", label: "Appointments"   },
  { id: "wearables",    label: "Wearables"      },
];

type Props = {
  profile: UserProfile;
  userEmail: string;
  memberSince: string;
  medications: MedicationEntry[];
  appointments: Appointment[];
  recentWearable: WearableRow[];
  activeTab: ProfileTab;
};

export default function ProfileClient({
  profile,
  userEmail,
  memberSince,
  medications,
  appointments,
  recentWearable,
  activeTab,
}: Props) {
  const router = useRouter();

  function goToTab(tab: ProfileTab) {
    const url =
      tab === "personal"
        ? "/dashboard/profile"
        : `/dashboard/profile?tab=${tab}`;
    router.push(url);
  }

  return (
    <div className="space-y-6">

      {/* ── Page header ── */}
      <div>
        <h1 className="text-base font-semibold text-gray-900">My Profile</h1>
        <p className="mt-1 text-xl text-gray-500">Personal info, health, appointments, and wearable data.</p>
      </div>

      {/* ── Tab switcher ── */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => goToTab(tab.id)}
            className={`rounded-full px-5 py-3 text-base font-medium transition-colors ${
              activeTab === tab.id
                ? "bg-rose-500 text-white"
                : "border border-gray-200 bg-white text-gray-500 hover:text-gray-800 hover:border-gray-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Tab 1: Personal Info ── */}
      {activeTab === "personal" && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Personal info form — wider column */}
          <div className="lg:col-span-3 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-5">
            <p className="text-lg font-semibold text-gray-900">Personal information</p>
            <PersonalInfoForm profile={profile} />
          </div>
          {/* Account card — narrower column */}
          <div className="lg:col-span-2 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-4">
            <p className="text-lg font-semibold text-gray-700">Account</p>
            <dl className="space-y-3">
              <div>
                <dt className="text-base font-semibold uppercase tracking-wider text-gray-400">Email</dt>
                <dd className="mt-0.5 text-lg text-gray-800">{userEmail}</dd>
              </div>
              <div>
                <dt className="text-base font-semibold uppercase tracking-wider text-gray-400">Member since</dt>
                <dd className="mt-0.5 text-lg text-gray-800">{memberSince}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* ── Tab 2: Health Profile ── */}
      {activeTab === "health" && (
        <div className="space-y-8">

          {/* Condition */}
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-3">
            <p className="text-base font-semibold text-gray-700">Condition</p>
            <ConditionEditor condition={profile.condition} />
          </div>

          {/* Pacemaker — read-only display */}
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-3">
            <p className="text-base font-semibold text-gray-700">Pacemaker / ICD</p>
            <p className="text-lg text-gray-800">{profile.has_pacemaker ? "Yes" : "No"}</p>
            <p className="text-sm text-gray-400">
              To update this, contact support or re-complete onboarding.
            </p>
          </div>

          {/* Medications — full MedicationManager */}
          <MedicationManager medications={medications} />

        </div>
      )}

      {/* ── Tab 3: Appointments ── */}
      {activeTab === "appointments" && (
        <div className="space-y-10">

          <section>
            <p className="text-base font-semibold uppercase tracking-widest text-gray-400 mb-4">
              Log an appointment
            </p>
            <AppointmentForm />
          </section>

          <section>
            <p className="text-base font-semibold uppercase tracking-widest text-gray-400 mb-4">
              Past appointments
              {appointments.length > 0 && (
                <span className="ml-2 normal-case font-normal text-gray-400">
                  ({appointments.length})
                </span>
              )}
            </p>
            {appointments.length > 0 ? (
              <AppointmentList appointments={appointments} />
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
                <p className="text-base text-gray-400">No appointments logged yet.</p>
                <p className="text-sm text-gray-400 mt-1">
                  Use the form above to record your first visit.
                </p>
              </div>
            )}
          </section>

        </div>
      )}

      {/* ── Tab 4: Wearables ── */}
      {activeTab === "wearables" && (
        <WearableImporter recentData={recentWearable} />
      )}

    </div>
  );
}
