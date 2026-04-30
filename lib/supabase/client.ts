// Browser-side Supabase client.
// Use this file in Client Components (files with "use client" at the top).
// createBrowserClient handles cookie-based session persistence in the browser.
// Call this function inside a component — do not export a singleton instance,
// because each call needs access to the current request cookies.

import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    // These two env vars are safe to expose to the browser (NEXT_PUBLIC_ prefix).
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
