"use client";

// AppointmentList — expandable cards for past appointments.

import { useState } from "react";
import type { Appointment, LabValues } from "@/lib/types";

const LAB_LABELS: Record<string, string> = {
  cholesterol_ldl: "LDL Cholesterol",
  bp_systolic:     "BP Systolic",
  bp_diastolic:    "BP Diastolic",
  bnp:             "BNP / NT-proBNP",
  a1c:             "A1C",
  weight_lbs:      "Weight",
};

const LAB_UNITS: Record<string, string> = {
  cholesterol_ldl: "mg/dL",
  bp_systolic:     "mmHg",
  bp_diastolic:    "mmHg",
  bnp:             "pg/mL",
  a1c:             "%",
  weight_lbs:      "lbs",
};

function LabChips({ labs }: { labs: LabValues }) {
  const entries = Object.entries(labs).filter(([, v]) => v != null);
  if (entries.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {entries.map(([k, v]) => (
        <span key={k} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-base text-blue-700">
          {LAB_LABELS[k] ?? k}: {v} {LAB_UNITS[k] ?? ""}
        </span>
      ))}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-base font-medium uppercase tracking-wide text-gray-400">{label}</dt>
      <dd className="mt-0.5 text-lg text-gray-700 whitespace-pre-wrap">{value}</dd>
    </div>
  );
}

function AppointmentCard({ appt }: { appt: Appointment }) {
  const [expanded, setExpanded] = useState(false);

  const apptDate = new Date(appt.appointment_date + "T12:00:00");
  const dateStr = apptDate.toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });

  const hasLabs = appt.lab_values && Object.values(appt.lab_values).some((v) => v != null);

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full text-left px-6 py-4 hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-medium text-gray-900">{dateStr}</p>
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-base font-medium text-rose-700">
                {appt.specialty}
              </span>
            </div>
            {appt.doctor_name && (
              <p className="text-base text-gray-500">{appt.doctor_name}</p>
            )}
            {appt.summary && (
              <p className="text-base text-gray-400 line-clamp-1">{appt.summary}</p>
            )}
            {hasLabs && appt.lab_values && <LabChips labs={appt.lab_values} />}
          </div>
          <span className="text-sm text-gray-300 mt-1 shrink-0">{expanded ? "▲" : "▼"}</span>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-gray-100 px-6 py-4">
          <dl className="space-y-4">
            <DetailRow label="Summary" value={appt.summary} />
            <DetailRow label="Medication changes" value={appt.medication_changes} />
            <DetailRow label="Doctor's instructions" value={appt.doctor_instructions} />
            {appt.next_appointment_date && (
              <div>
                <dt className="text-base font-medium uppercase tracking-wide text-gray-400">
                  Next appointment
                </dt>
                <dd className="mt-0.5 text-lg text-gray-700">
                  {new Date(appt.next_appointment_date + "T12:00:00").toLocaleDateString("en-US", {
                    month: "long", day: "numeric", year: "numeric",
                  })}
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </div>
  );
}

export default function AppointmentList({ appointments }: { appointments: Appointment[] }) {
  return (
    <div className="space-y-3">
      {appointments.map((appt) => (
        <AppointmentCard key={appt.id} appt={appt} />
      ))}
    </div>
  );
}
