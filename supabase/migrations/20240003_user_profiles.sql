-- Migration: create user_profiles table.
-- Stores onboarding data — condition, medications, pacemaker status.
-- One row per user, created during first-run onboarding.

create table public.user_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  condition    text not null,
  medications  text[] not null default '{}',
  has_pacemaker boolean not null default false,
  created_at   timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

create policy "Users can read their own profile"
  on public.user_profiles for select
  using (auth.uid() = user_id);

create policy "Users can insert their own profile"
  on public.user_profiles for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own profile"
  on public.user_profiles for update
  using (auth.uid() = user_id);
