"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { LabValues, AppointmentSpecialty } from "@/lib/types";

export async function saveAppointment(data: {
  appointment_date: string;
  specialty: AppointmentSpecialty;
  doctor_name: string;
  summary: string;
  medication_changes: string;
  lab_values: LabValues;
  doctor_instructions: string;
  next_appointment_date: string;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  if (!data.appointment_date) return { error: "Appointment date is required." };
  const appointmentDate = new Date(`${data.appointment_date}T12:00:00`);
  if (Number.isNaN(appointmentDate.getTime())) {
    return { error: "Appointment date is invalid." };
  }
  if (appointmentDate > new Date()) {
    return { error: "Appointment date cannot be in the future." };
  }

  // Strip empty strings and build clean lab_values object
  const cleanLabs: LabValues = {};
  for (const [k, v] of Object.entries(data.lab_values)) {
    const n = Number(v);
    if (v != null && !isNaN(n)) {
      if (n < 0 || n > 1500) {
        return { error: `Lab value for ${k} appears out of range.` };
      }
      (cleanLabs as Record<string, number>)[k] = n;
    }
  }

  const { error } = await supabase.from("appointments").insert({
    user_id: user.id,
    appointment_date: data.appointment_date,
    specialty: data.specialty,
    doctor_name: data.doctor_name.trim() || null,
    summary: data.summary.trim() || null,
    medication_changes: data.medication_changes.trim() || null,
    lab_values: Object.keys(cleanLabs).length > 0 ? cleanLabs : null,
    doctor_instructions: data.doctor_instructions.trim() || null,
    next_appointment_date: data.next_appointment_date || null,
  });

  if (error) return { error: error.message };
  revalidatePath("/dashboard/appointments");
}
