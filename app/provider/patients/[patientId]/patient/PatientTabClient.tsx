"use client";

// PatientTabClient — interactive client for the Patient tab.
// Renders the summary card, messages thread, autosave notes, and medications.

import { useState, useRef } from "react";
import MessageThread from "@/components/MessageThread";
import { saveProviderNote } from "../actions";
import type { Message, MedicationEntry } from "@/lib/types";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function calcAge(dob: string | null): number | null {
  if (!dob) return null;
  const today = new Date();
  const birth = new Date(dob);
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

function daysAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24));
  if (diff === 0) return "today";
  if (diff === 1) return "yesterday";
  return `${diff} days ago`;
}

function fmt(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric",
  });
}

// ─── Autosave notes ───────────────────────────────────────────────────────────

function AutosaveNotes({
  patientId,
  patientName,
  initialNote,
}: {
  patientId: string;
  patientName: string;
  initialNote: string;
}) {
  const [note, setNote]   = useState(initialNote);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const value = e.target.value;
    setNote(value);
    setStatus("idle");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      setStatus("saving");
      const result = await saveProviderNote(patientId, value);
      setStatus(result.error ? "idle" : "saved");
    }, 2000);
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-2">
        <p className="text-base font-semibold text-gray-700">Private notes</p>
        <span
          className={`text-sm transition-opacity ${
            status === "saving" ? "text-gray-400 opacity-100" :
            status === "saved"  ? "text-emerald-600 opacity-100" :
            "opacity-0"
          }`}
        >
          {status === "saving" ? "Saving…" : "Saved"}
        </span>
      </div>
      <p className="text-sm text-gray-400 mb-3">
        Only you can see these — never shared with the patient or other providers.
      </p>
      <textarea
        value={note}
        onChange={handleChange}
        placeholder={`Private notes about ${patientName}. Only you can see these.`}
        className="flex-1 w-full rounded-xl border border-gray-200 px-4 py-3 text-base text-gray-900 resize-none focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 min-h-[220px]"
      />
    </div>
  );
}

// ─── Props ────────────────────────────────────────────────────────────────────

type ProfileProps = {
  condition: string | null;
  has_pacemaker: boolean;
  date_of_birth: string | null;
  phone_number: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  medications: MedicationEntry[];
};

type Props = {
  patientId: string;
  patientName: string;
  profile: ProfileProps;
  connectedSince: string | null;
  lastCheckInAt: string | null;
  messages: Message[];
  currentUserId: string;
  initialNote: string;
  onSend: (content: string) => Promise<{ error?: string }>;
};

// ─── Row helpers for the summary card ────────────────────────────────────────

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-semibold uppercase tracking-wider text-gray-400">{label}</dt>
      <dd className="mt-0.5 text-base text-gray-800">{value}</dd>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function PatientTabClient({
  patientId,
  patientName,
  profile,
  connectedSince,
  lastCheckInAt,
  messages,
  currentUserId,
  initialNote,
  onSend,
}: Props) {
  const age = calcAge(profile.date_of_birth);
  const activeMeds = profile.medications.filter((m) => m.active);

  return (
    <div className="space-y-6">

      {/* ── Summary card ── */}
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-gray-900 mb-4">{patientName}</h2>
        <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
          {age != null && (
            <InfoRow label="Age" value={`${age} years old`} />
          )}
          <InfoRow label="Condition" value={profile.condition || "—"} />
          {profile.has_pacemaker && (
            <InfoRow
              label="Pacemaker / ICD"
              value={
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-sm font-medium text-amber-700">
                  Yes
                </span>
              }
            />
          )}
          <InfoRow label="Phone" value={profile.phone_number || "—"} />
          {(profile.emergency_contact_name || profile.emergency_contact_phone) && (
            <InfoRow
              label="Emergency contact"
              value={[profile.emergency_contact_name, profile.emergency_contact_phone]
                .filter(Boolean)
                .join(" · ")}
            />
          )}
          <InfoRow
            label="Connected since"
            value={connectedSince ? fmt(connectedSince) : "—"}
          />
          <InfoRow
            label="Last check-in"
            value={
              lastCheckInAt ? (
                <span>
                  {fmt(lastCheckInAt)}{" "}
                  <span className="text-gray-400">({daysAgo(lastCheckInAt)})</span>
                </span>
              ) : (
                <span className="text-gray-400">No check-ins yet</span>
              )
            }
          />
        </dl>
      </div>

      {/* ── Messages + Notes — two columns ── */}
      <div className="grid lg:grid-cols-5 gap-6">

        {/* Messages (60% ≈ 3 / 5 columns)
            flex flex-col so the MessageThread wrapper can flex-1 fill the space
            below the heading text, keeping the send bar inside the card border. */}
        <div className="lg:col-span-3 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm flex flex-col min-h-[400px]">
          <h2 className="text-base font-semibold text-gray-700 mb-1 shrink-0">Messages</h2>
          <p className="text-sm text-gray-400 mb-4 shrink-0">
            {messages.length === 0
              ? `No messages yet. Start a conversation with ${patientName}.`
              : `Thread with ${patientName}`}
          </p>
          {/* Wrapper takes remaining height so MessageThread's h-full resolves
              correctly and the send bar pins to the card's bottom padding edge. */}
          <div className="flex-1 min-h-0 overflow-hidden">
            <MessageThread
              messages={messages}
              currentUserId={currentUserId}
              recipientId={patientId}
              onSend={onSend}
            />
          </div>
        </div>

        {/* Private notes (40% ≈ 2 / 5 columns) — min-h matches Messages card */}
        <div className="lg:col-span-2 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm min-h-[400px]">
          <AutosaveNotes
            patientId={patientId}
            patientName={patientName}
            initialNote={initialNote}
          />
        </div>
      </div>

      {/* ── Medications ── */}
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-gray-700 mb-1">Current medications</h2>
        <p className="text-sm text-gray-400 mb-4">
          Patient-logged — read only. Patients update this in their profile.
        </p>
        {activeMeds.length === 0 ? (
          <p className="text-base text-gray-400">No medications logged.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {activeMeds.map((med) => (
              <div
                key={med.name}
                className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3"
              >
                <p className="text-base font-medium text-gray-800">{med.name}</p>
                {(med.dose || med.frequency) && (
                  <p className="text-sm text-gray-400 mt-0.5">
                    {[med.dose, med.frequency?.toLowerCase()].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
