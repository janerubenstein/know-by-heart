-- Migration: Add flights_climbed to wearable_data
-- Run this in the Supabase dashboard SQL editor.

ALTER TABLE public.wearable_data
  ADD COLUMN IF NOT EXISTS flights_climbed integer;
