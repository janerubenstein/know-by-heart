-- Migration: add blood pressure, weight, sodium intake, and per-medication
-- tracking columns to check_ins.

alter table public.check_ins
  add column blood_pressure_systolic  integer,
  add column blood_pressure_diastolic integer,
  add column weight_lbs               numeric(5, 1),
  add column sodium_intake            text check (sodium_intake in ('low', 'moderate', 'high')),
  add column medications_taken        text[] not null default '{}';
