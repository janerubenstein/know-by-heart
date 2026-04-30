-- Migration: Provider report generation
-- Allows providers to insert reports on behalf of connected patients
-- and tracks which provider generated each report.
--
-- Run this in the Supabase dashboard SQL editor.

-- ─── 1. Add provider_user_id to reports ──────────────────────────────────────
-- NULL = patient generated the report (existing behavior unchanged)
-- Set  = provider generated the report on behalf of this patient
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS provider_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- ─── 2. INSERT policy for providers ──────────────────────────────────────────
-- A provider may insert a report row where:
--   • reports.user_id  is a patient actively connected to them
--   • reports.provider_user_id is their own auth.uid()
CREATE POLICY "Provider inserts report for connected patient"
  ON public.reports
  FOR INSERT
  WITH CHECK (
    auth.uid() = provider_user_id
    AND EXISTS (
      SELECT 1 FROM public.patient_provider_connections
      WHERE provider_user_id = auth.uid()
        AND patient_user_id  = reports.user_id
        AND status = 'active'
    )
  );
