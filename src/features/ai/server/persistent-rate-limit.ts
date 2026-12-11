import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createRateLimiter, type RateLimitResult } from "../rate-limit";

type Options = { name: string; max: number; windowMs: number };

/**
 * Rate limiter shared by every server instance, backed by `consume_rate_limit` in Postgres.
 * If the database call fails it falls back to the per-instance in-memory limiter, so an outage
 * never opens the budget completely and never blocks everyone either.
 */
export function createPersistentRateLimiter({ name, max, windowMs }: Options) {
  const fallback = createRateLimiter({ max, windowMs });

  return {
    async check(key: string): Promise<RateLimitResult> {
      try {
        const { data, error } = await createAdminClient().rpc("consume_rate_limit", {
          p_key: `${name}:${key}`,
          p_max: max,
          p_window_seconds: Math.ceil(windowMs / 1000),
        });
        if (error || typeof data !== "number") return fallback.check(key);
        return data === 0 ? { allowed: true } : { allowed: false, retryAfterSeconds: data };
      } catch {
        return fallback.check(key);
      }
    },
  };
}
