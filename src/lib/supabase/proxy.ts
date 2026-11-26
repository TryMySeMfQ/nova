import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env/public";
import { EnvValidationError } from "@/lib/env/schema";

/**
 * Refreshes the Supabase auth session on each request and forwards the
 * refreshed cookies, with the anti-cache headers the library provides.
 * Called from src/proxy.ts. It does NOT authorize anything: access control
 * lives in server-side checks and RLS.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let env;
  try {
    env = getPublicEnv();
  } catch (error) {
    // Fail loudly in production. In development and CI, where Supabase may not
    // be configured yet, let the request through with a warning.
    if (error instanceof EnvValidationError && process.env.NODE_ENV !== "production") {
      console.warn(`[supabase/proxy] ${error.message}\nSession refresh skipped.`);
      return NextResponse.next({ request });
    }
    throw error;
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          // Responses that set auth cookies must not be cached by a CDN.
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // Validates the JWT and refreshes the session if needed. Do not run code
  // between createServerClient and this call.
  await supabase.auth.getClaims();

  return response;
}
