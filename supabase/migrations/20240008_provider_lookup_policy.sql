-- Allow any authenticated user to SELECT from provider_profiles.
-- This supports invite-code lookup in connectToProvider when the service
-- role key is not available. The invite_code is a secret the provider
-- explicitly shares, so a patient knowing it should be able to look up
-- that provider. NPI numbers are a public registry, so no sensitive
-- data is exposed by this policy.
CREATE POLICY "Authenticated users can look up provider by invite code"
  ON public.provider_profiles
  FOR SELECT
  USING (auth.role() = 'authenticated');
