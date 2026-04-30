-- Ensure authenticated users can look up a provider by invite_code.
-- This policy must exist for connectToProvider to work when
-- SUPABASE_SERVICE_ROLE_KEY is not configured.
--
-- Safe to run even if the policy already exists (uses DROP IF EXISTS first).

DROP POLICY IF EXISTS "Authenticated users can look up provider by invite code"
  ON public.provider_profiles;

CREATE POLICY "Authenticated users can look up provider by invite code"
  ON public.provider_profiles
  FOR SELECT
  USING (auth.role() = 'authenticated');
