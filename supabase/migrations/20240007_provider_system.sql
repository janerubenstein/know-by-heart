-- Migration: Provider system
-- Run this in the Supabase dashboard SQL editor.

-- ─── 1. Add account_type to user_profiles ────────────────────────────────────
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'patient';

-- ─── 2. provider_profiles ─────────────────────────────────────────────────────
CREATE TABLE public.provider_profiles (
  user_id       uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name     text NOT NULL,
  specialty     text NOT NULL,
  practice_name text,
  npi_number    text,
  invite_code   text NOT NULL UNIQUE,
  created_at    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.provider_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Providers manage own profile"
  ON public.provider_profiles
  FOR ALL
  USING (auth.uid() = user_id);

CREATE POLICY "Connected patients can read provider profile"
  ON public.provider_profiles
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_provider_connections
      WHERE provider_user_id = provider_profiles.user_id
        AND patient_user_id  = auth.uid()
        AND status = 'active'
    )
  );

-- ─── 3. patient_provider_connections ─────────────────────────────────────────
CREATE TABLE public.patient_provider_connections (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_user_id   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_user_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connected_at      timestamptz NOT NULL DEFAULT now(),
  status            text NOT NULL DEFAULT 'active',
  UNIQUE(patient_user_id, provider_user_id)
);
ALTER TABLE public.patient_provider_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Patient sees own connections"
  ON public.patient_provider_connections
  FOR SELECT USING (auth.uid() = patient_user_id);

CREATE POLICY "Patient creates connection"
  ON public.patient_provider_connections
  FOR INSERT WITH CHECK (auth.uid() = patient_user_id);

CREATE POLICY "Patient updates connection"
  ON public.patient_provider_connections
  FOR UPDATE USING (auth.uid() = patient_user_id);

CREATE POLICY "Provider sees connections to them"
  ON public.patient_provider_connections
  FOR SELECT USING (auth.uid() = provider_user_id);

-- ─── 4. Provider RLS on existing tables ──────────────────────────────────────

-- Allow providers to read user_profiles of connected patients
CREATE POLICY "Provider reads connected patient profiles"
  ON public.user_profiles
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_provider_connections
      WHERE provider_user_id = auth.uid()
        AND patient_user_id  = user_profiles.user_id
        AND status = 'active'
    )
  );

-- Allow providers to read check_ins of connected patients
CREATE POLICY "Provider reads connected patient check-ins"
  ON public.check_ins
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_provider_connections
      WHERE provider_user_id = auth.uid()
        AND patient_user_id  = check_ins.user_id
        AND status = 'active'
    )
  );

-- Allow providers to read appointments of connected patients
CREATE POLICY "Provider reads connected patient appointments"
  ON public.appointments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_provider_connections
      WHERE provider_user_id = auth.uid()
        AND patient_user_id  = appointments.user_id
        AND status = 'active'
    )
  );

-- ─── 5. reports ───────────────────────────────────────────────────────────────
-- Persists generated AI reports so providers can view a patient's latest report.
CREATE TABLE public.reports (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content         text NOT NULL,
  date_range_from date NOT NULL,
  date_range_to   date NOT NULL,
  generated_at    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Patient manages own reports"
  ON public.reports
  FOR ALL
  USING (auth.uid() = user_id);

CREATE POLICY "Provider reads connected patient reports"
  ON public.reports
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_provider_connections
      WHERE provider_user_id = auth.uid()
        AND patient_user_id  = reports.user_id
        AND status = 'active'
    )
  );

-- ─── 6. messages ─────────────────────────────────────────────────────────────
CREATE TABLE public.messages (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content           text NOT NULL,
  sent_at           timestamptz NOT NULL DEFAULT now(),
  read_at           timestamptz,
  thread_id         text NOT NULL
);
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own messages"
  ON public.messages
  FOR SELECT
  USING (auth.uid() = sender_user_id OR auth.uid() = recipient_user_id);

CREATE POLICY "Connected users can send messages"
  ON public.messages
  FOR INSERT
  WITH CHECK (
    auth.uid() = sender_user_id
    AND EXISTS (
      SELECT 1 FROM public.patient_provider_connections
      WHERE (
          (patient_user_id  = auth.uid() AND provider_user_id = recipient_user_id)
          OR
          (provider_user_id = auth.uid() AND patient_user_id  = recipient_user_id)
        )
        AND status = 'active'
    )
  );

CREATE POLICY "Recipient can mark messages read"
  ON public.messages
  FOR UPDATE
  USING (auth.uid() = recipient_user_id);

-- ─── 7. provider_notes ───────────────────────────────────────────────────────
-- Private notes a provider writes about a patient — only visible to that provider.
CREATE TABLE public.provider_notes (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_user_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  patient_user_id   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  note              text NOT NULL DEFAULT '',
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_user_id, patient_user_id)
);
ALTER TABLE public.provider_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Provider manages own notes"
  ON public.provider_notes
  FOR ALL
  USING (auth.uid() = provider_user_id);
