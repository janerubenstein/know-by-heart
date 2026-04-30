-- Add Whoop-specific columns to wearable_data.
-- Run this in the Supabase SQL editor before importing Whoop data.

ALTER TABLE public.wearable_data
  ADD COLUMN IF NOT EXISTS recovery_score      numeric,
  ADD COLUMN IF NOT EXISTS strain_score        numeric,
  ADD COLUMN IF NOT EXISTS respiratory_rate    numeric,
  ADD COLUMN IF NOT EXISTS skin_temp_celsius   numeric,
  ADD COLUMN IF NOT EXISTS sleep_performance_pct numeric;
