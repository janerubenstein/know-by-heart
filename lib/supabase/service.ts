// Service-role Supabase client.
// Bypasses RLS entirely — use ONLY for trusted server-side operations
// where a user-context read would be blocked by policy but the action
// is still safe (e.g. looking up a provider by invite code before a
// connection record exists).
//
// Requires SUPABASE_SERVICE_ROLE_KEY in .env.local.
// Never expose this client or its key to the browser.

import { createClient } from "@supabase/supabase-js";

export function createServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. Add it to .env.local."
    );
  }
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key);
}

// Returns null if SUPABASE_SERVICE_ROLE_KEY is not configured.
// Use this when a regular-client fallback is acceptable (e.g. an RLS
// policy covers the query for authenticated users).
export function tryCreateServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key);
}
