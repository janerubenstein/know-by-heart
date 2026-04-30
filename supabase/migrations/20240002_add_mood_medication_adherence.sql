-- Migration: add mood_level and medication_adherence columns to check_ins.
-- mood_level tracks emotional wellbeing on the same 1-10 scale as energy/stress.
-- medication_adherence replaces the free-text medications field for structured tracking.
-- The original `medications` text column is kept for free-text medication notes.

alter table public.check_ins
  add column mood_level         smallint check (mood_level between 1 and 10),
  add column medication_adherence text    check (medication_adherence in ('yes', 'no', 'partial'));
