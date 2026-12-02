/**
 * Sliding-window rate limiter kept in memory. It protects the API budget from one person
 * hammering the assistant. Limitation: each server instance has its own counters, so on a
 * serverless host the real ceiling is "limit x instances" (see docs/specs/ai-assistant.md).
 */
export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export function createRateLimiter({ max, windowMs }: { max: number; windowMs: number }) {
  const hits = new Map<string, number[]>();

  return {
    check(key: string, now: number = Date.now()): RateLimitResult {
      const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) };
      }
      recent.push(now);
      hits.set(key, recent);
      // Drop idle keys so the map cannot grow without bound.
      if (hits.size > 5000) {
        for (const [otherKey, times] of hits) {
          if (times.every((time) => now - time >= windowMs)) hits.delete(otherKey);
        }
      }
      return { allowed: true };
    },
  };
}
