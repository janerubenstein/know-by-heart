-- Migration: convert user_profiles.medications from text[] to jsonb.
-- Each medication is now a structured object:
-- { name, dose, frequency, active, added_date, discontinued_date }
--
-- Run this in the Supabase SQL editor.

-- Step 1: Add new jsonb column
ALTER TABLE public.user_profiles
  ADD COLUMN medications_new jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Step 2: Migrate existing string arrays to structured objects
-- Existing entries (name-only strings) get empty dose/frequency fields.
UPDATE public.user_profiles
SET medications_new = (
  SELECT jsonb_agg(
    jsonb_build_object(
      'name',               med_name,
      'dose',               '',
      'frequency',          'Once daily',
      'active',             true,
      'added_date',         to_char(created_at, 'YYYY-MM-DD'),
      'discontinued_date',  null
    )
  )
  FROM unnest(medications) AS med_name
  WHERE array_length(medications, 1) > 0
)
WHERE array_length(medications, 1) > 0;

-- Step 3: Drop old column, rename new one
ALTER TABLE public.user_profiles DROP COLUMN medications;
ALTER TABLE public.user_profiles RENAME COLUMN medications_new TO medications;
