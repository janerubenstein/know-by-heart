-- Migration: add provider verification fields for trust and onboarding workflows.

alter table public.provider_profiles
  add column if not exists verification_status text not null default 'unverified',
  add column if not exists verified_at timestamptz,
  add column if not exists verification_notes text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'provider_profiles_verification_status_check'
  ) then
    alter table public.provider_profiles
      add constraint provider_profiles_verification_status_check
      check (verification_status in ('unverified', 'pending', 'verified'));
  end if;
end $$;
