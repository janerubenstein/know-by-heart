-- Migration: Wearable data (Apple Health import)
-- Run this in the Supabase dashboard SQL editor.

-- ─── wearable_data table ─────────────────────────────────────────────────────
-- One row per user per day per source device.
-- Each column holds the daily aggregate for that metric.

CREATE TABLE public.wearable_data (
  id                  uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id             uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  date                date NOT NULL,
  source              text NOT NULL DEFAULT 'apple_health',
  resting_heart_rate  numeric,           -- bpm (count/min)
  hrv_ms              numeric,           -- HRV SDNN in milliseconds (daily average)
  oxygen_saturation   numeric,           -- SpO2 as percentage (e.g. 98.0)
  step_count          integer,           -- total steps that day
  sleep_hours         numeric,           -- total hours asleep that night
  created_at          timestamptz DEFAULT now(),
  UNIQUE(user_id, date, source)
);

ALTER TABLE public.wearable_data ENABLE ROW LEVEL SECURITY;

-- Patients can do anything with their own rows
CREATE POLICY "Users manage own wearable data"
  ON public.wearable_data
  FOR ALL
  USING (auth.uid() = user_id);

-- Connected providers can read a patient's wearable data
-- (mirrors the pattern used for check_ins)
CREATE POLICY "Provider reads connected patient wearable data"
  ON public.wearable_data
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_provider_connections
      WHERE provider_user_id = auth.uid()
        AND patient_user_id  = wearable_data.user_id
        AND status = 'active'
    )
  );
