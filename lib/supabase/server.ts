// Server-side Supabase client.
// Use this file in Server Components, Server Actions, and Route Handlers.
// It reads and writes cookies via Next.js's cookies() API so that
// the user's session is available during server-side rendering.

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  // cookies() returns the Next.js cookie store for the current request.
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // Read all cookies from the request.
        getAll() {
          return cookieStore.getAll();
        },
        // Write one or more cookies (used when refreshing the session token).
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // setAll is called from a Server Component where cookies cannot be
            // mutated. This is safe to ignore — the middleware will handle
            // session refreshes for every request.
          }
        },
      },
    }
  );
}
