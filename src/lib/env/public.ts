import { parseEnv, publicEnvSchema, type PublicEnv } from "./schema";

/**
 * Public (browser-safe) environment variables.
 *
 * Each NEXT_PUBLIC_* variable is read literally because Next.js only inlines
 * them into the browser bundle when accessed as process.env.NEXT_PUBLIC_X.
 * Validation runs when this function is called, not at import time.
 */
export function getPublicEnv(): PublicEnv {
  return parseEnv(
    publicEnvSchema,
    {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
    },
    "public",
  );
}

/**
 * Base URL of the site, without a trailing slash, used to build links that
 * leave the app (for example the e-mail confirmation link).
 * Never derived from request headers: a forged Host header could poison
 * password-reset links.
 */
export function getSiteUrl(): string {
  const { NEXT_PUBLIC_SITE_URL } = getPublicEnv();
  if (NEXT_PUBLIC_SITE_URL) return NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
  throw new Error("NEXT_PUBLIC_SITE_URL is required in production.");
}
