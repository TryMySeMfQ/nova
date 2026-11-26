import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getPublicEnv } from "@/lib/env/public";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Runs with the signed-in user's session, so RLS stays in effect.
 *
 * Create one client per request: do not cache it in a module-level variable.
 */
export async function createClient() {
  // Supabase validates the session using the current time (Date.now()), which
  // Next.js does not allow while prerendering. Opting out of prerendering here
  // makes every use of this client request-time only.
  await connection();
  const cookieStore = await cookies();
  const env = getPublicEnv();

  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Components cannot write cookies. This is safe to ignore
            // because proxy.ts refreshes the session on every request.
          }
        },
      },
    },
  );
}
