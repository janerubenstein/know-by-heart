-- Migration: add personal info fields to user_profiles
-- Run this manually in the Supabase SQL editor (Dashboard → SQL Editor → New query).

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS display_name            text,
  ADD COLUMN IF NOT EXISTS date_of_birth           date,
  ADD COLUMN IF NOT EXISTS phone_number            text,
  ADD COLUMN IF NOT EXISTS emergency_contact_name  text,
  ADD COLUMN IF NOT EXISTS emergency_contact_phone text;
