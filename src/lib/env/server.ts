import "server-only";
import { parseEnv, serverEnvSchema, type ServerEnv } from "./schema";

/**
 * Server-only environment variables (secrets).
 *
 * The "server-only" import makes the build fail if this module is ever
 * imported from client code. Validation runs when this function is called.
 */
export function getServerEnv(): ServerEnv {
  return parseEnv(
    serverEnvSchema,
    {
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
    "server",
  );
}
