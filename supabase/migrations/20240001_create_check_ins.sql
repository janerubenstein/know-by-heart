-- Migration: create check_ins table
-- Stores daily health check-in entries submitted by users.
-- user_id references auth.users so each row is tied to a Supabase auth account.

create table public.check_ins (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now(),

  -- Numeric health indicators (1-10 scale or hours)
  energy_level  smallint check (energy_level between 1 and 10),
  sleep_hours   numeric(4, 1),
  stress_level  smallint check (stress_level between 1 and 10),

  -- Free-text fields
  symptoms         text,
  diet_notes       text,
  exercise         text,
  medications      text,
  additional_notes text
);

-- Only the owning user can read or write their own rows.
alter table public.check_ins enable row level security;

create policy "Users can read their own check-ins"
  on public.check_ins for select
  using (auth.uid() = user_id);

create policy "Users can insert their own check-ins"
  on public.check_ins for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own check-ins"
  on public.check_ins for update
  using (auth.uid() = user_id);

create policy "Users can delete their own check-ins"
  on public.check_ins for delete
  using (auth.uid() = user_id);
