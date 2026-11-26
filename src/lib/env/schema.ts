import { z } from "zod";

/**
 * Environment variable schemas.
 *
 * Rules (see docs/quality/SECURITY.md):
 * - Public schema: every key MUST start with NEXT_PUBLIC_ (exposed to the browser).
 * - Server schema: no key may start with NEXT_PUBLIC_ (secrets never reach the browser).
 */
export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  // Base URL of this site, used in e-mail links. Optional in development
  // (defaults to http://localhost:3000); required in production.
  NEXT_PUBLIC_SITE_URL: z.url().optional(),
});

export const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class EnvValidationError extends Error {
  constructor(scope: string, issues: string[]) {
    super(
      `Invalid ${scope} environment variables:\n${issues.map((i) => `- ${i}`).join("\n")}`,
    );
    this.name = "EnvValidationError";
  }
}

/**
 * Validates a source object against a schema.
 * The error message lists variable names and reasons only, never their values,
 * so secrets cannot leak through logs or error pages.
 */
export function parseEnv<T extends z.ZodType>(
  schema: T,
  source: Record<string, unknown>,
  scope: string,
): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map(
      (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`,
    );
    throw new EnvValidationError(scope, issues);
  }
  return result.data;
}
