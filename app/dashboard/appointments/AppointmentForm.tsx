"use client";

// AppointmentForm — collects appointment details and saves via server action.

import { useState, useTransition } from "react";
import { saveAppointment } from "./actions";
import { APPOINTMENT_SPECIALTIES, type AppointmentSpecialty } from "@/lib/types";

const inputClass = "w-full rounded-xl border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100";
const labelClass = "block text-lg font-medium text-gray-700";
const optionalLabel = <span className="ml-1.5 text-sm font-normal text-gray-400">Optional</span>;

function Field({ label, optional = false, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className={labelClass}>{label}{optional && optionalLabel}</label>
      {children}
    </div>
  );
}

export default function AppointmentForm() {
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = new Date().toISOString().split("T")[0];
  const [date, setDate] = useState(today);
  const [specialty, setSpecialty] = useState<AppointmentSpecialty>("Cardiologist");
  const [doctorName, setDoctorName] = useState("");
  const [summary, setSummary] = useState("");
  const [medChanges, setMedChanges] = useState("");
  const [instructions, setInstructions] = useState("");
  const [nextDate, setNextDate] = useState("");

  // Lab values
  const [ldl, setLdl] = useState("");
  const [bpSys, setBpSys] = useState("");
  const [bpDia, setBpDia] = useState("");
  const [bnp, setBnp] = useState("");
  const [a1c, setA1c] = useState("");
  const [weightLbs, setWeightLbs] = useState("");

  function reset() {
    setDate(today); setSpecialty("Cardiologist"); setDoctorName("");
    setSummary(""); setMedChanges(""); setInstructions(""); setNextDate("");
    setLdl(""); setBpSys(""); setBpDia(""); setBnp(""); setA1c(""); setWeightLbs("");
  }

  function handleSave() {
    if (!date) { setError("Please select an appointment date."); return; }
    setError(null);
    startTransition(async () => {
      const result = await saveAppointment({
        appointment_date: date,
        specialty,
        doctor_name: doctorName,
        summary,
        medication_changes: medChanges,
        lab_values: {
          cholesterol_ldl: ldl ? Number(ldl) : undefined,
          bp_systolic: bpSys ? Number(bpSys) : undefined,
          bp_diastolic: bpDia ? Number(bpDia) : undefined,
          bnp: bnp ? Number(bnp) : undefined,
          a1c: a1c ? Number(a1c) : undefined,
          weight_lbs: weightLbs ? Number(weightLbs) : undefined,
        },
        doctor_instructions: instructions,
        next_appointment_date: nextDate,
      });
      if (result?.error) { setError(result.error); return; }
      reset();
      setSaved(true);
      setTimeout(() => setSaved(false), 4000);
    });
  }

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-6">
      {/* Basic info */}
      <div className="grid sm:grid-cols-3 gap-4">
        <Field label="Appointment date">
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)}
            className={inputClass} />
        </Field>
        <Field label="Specialty">
          <select value={specialty} onChange={(e) => setSpecialty(e.target.value as AppointmentSpecialty)}
            className={`${inputClass} bg-white`}>
            {APPOINTMENT_SPECIALTIES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Doctor name" optional>
          <input type="text" value={doctorName} onChange={(e) => setDoctorName(e.target.value)}
            placeholder="e.g. Dr. Patel" className={inputClass} />
        </Field>
      </div>

      {/* Summary */}
      <Field label="What was discussed?" optional>
        <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)}
          placeholder="Summary of the visit, concerns raised, doctor's assessment..."
          className={`${inputClass} resize-none`} />
      </Field>

      {/* Medication changes */}
      <Field label="Medication changes" optional>
        <textarea rows={2} value={medChanges} onChange={(e) => setMedChanges(e.target.value)}
          placeholder="e.g. Lisinopril increased to 20mg. Aspirin discontinued. Added Furosemide 40mg."
          className={`${inputClass} resize-none`} />
      </Field>

      {/* Lab values */}
      <div className="space-y-3">
        <div>
          <p className={labelClass}>Lab values{optionalLabel}</p>
          <p className="text-sm text-gray-400 mt-0.5">
            Fill in any values your doctor shared. Leave blank if not measured.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            { label: "LDL Cholesterol (mg/dL)", val: ldl, set: setLdl, placeholder: "e.g. 95" },
            { label: "BNP / NT-proBNP (pg/mL)", val: bnp, set: setBnp, placeholder: "e.g. 450" },
            { label: "A1C (%)", val: a1c, set: setA1c, placeholder: "e.g. 6.2" },
            { label: "Weight (lbs)", val: weightLbs, set: setWeightLbs, placeholder: "e.g. 182" },
          ].map(({ label, val, set, placeholder }) => (
            <div key={label} className="space-y-1">
              <label className="block text-sm text-gray-500">{label}</label>
              <input type="number" value={val} onChange={(e) => set(e.target.value)}
                placeholder={placeholder} className={`${inputClass} text-center`} />
            </div>
          ))}
          {/* Blood pressure — two fields */}
          <div className="space-y-1">
            <label className="block text-sm text-gray-500">Blood pressure (mmHg)</label>
            <div className="flex items-center gap-1.5">
              <input type="number" value={bpSys} onChange={(e) => setBpSys(e.target.value)}
                placeholder="120" className={`${inputClass} text-center`} />
              <span className="text-gray-400">/</span>
              <input type="number" value={bpDia} onChange={(e) => setBpDia(e.target.value)}
                placeholder="80" className={`${inputClass} text-center`} />
            </div>
          </div>
        </div>
      </div>

      {/* Instructions + next appointment */}
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Doctor's instructions" optional>
          <textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)}
            placeholder="e.g. Reduce sodium, weigh daily, call if weight increases more than 2 lbs..."
            className={`${inputClass} resize-none`} />
        </Field>
        <Field label="Next appointment date" optional>
          <input type="date" value={nextDate} min={today} onChange={(e) => setNextDate(e.target.value)}
            className={inputClass} />
        </Field>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-base text-red-600">{error}</p>}

      {saved && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-base text-emerald-700">
          Appointment logged successfully.
        </p>
      )}

      <button onClick={handleSave} disabled={isPending}
        className="w-full rounded-xl bg-rose-500 px-4 py-3.5 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
        {isPending ? "Saving…" : "Save appointment"}
      </button>
    </div>
  );
}
