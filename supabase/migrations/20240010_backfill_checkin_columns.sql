-- Migration: ensure all newer check-in columns exist in older databases.
-- Some environments were created before these columns were introduced.

alter table public.check_ins
  add column if not exists mood_level smallint,
  add column if not exists medication_adherence text,
  add column if not exists blood_pressure_systolic integer,
  add column if not exists blood_pressure_diastolic integer,
  add column if not exists weight_lbs numeric(5, 1),
  add column if not exists sodium_intake text,
  add column if not exists medications_taken text[] not null default '{}';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'check_ins_mood_level_check'
  ) then
    alter table public.check_ins
      add constraint check_ins_mood_level_check
      check (mood_level between 1 and 10);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'check_ins_medication_adherence_check'
  ) then
    alter table public.check_ins
      add constraint check_ins_medication_adherence_check
      check (medication_adherence in ('yes', 'no', 'partial'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'check_ins_sodium_intake_check'
  ) then
    alter table public.check_ins
      add constraint check_ins_sodium_intake_check
      check (sodium_intake in ('low', 'moderate', 'high'));
  end if;
end $$;
