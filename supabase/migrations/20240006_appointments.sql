-- Migration: create appointments table.
-- Stores records of medical appointments including lab values and doctor notes.
--
-- Run this in the Supabase SQL editor.

CREATE TABLE public.appointments (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  appointment_date      date NOT NULL,
  specialty             text NOT NULL CHECK (specialty IN ('Cardiologist', 'Primary Care', 'Other')),
  doctor_name           text,
  summary               text,
  medication_changes    text,
  lab_values            jsonb DEFAULT '{}'::jsonb,
  doctor_instructions   text,
  next_appointment_date date,
  created_at            timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own appointments"
  ON public.appointments FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own appointments"
  ON public.appointments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own appointments"
  ON public.appointments FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own appointments"
  ON public.appointments FOR DELETE
  USING (auth.uid() = user_id);
