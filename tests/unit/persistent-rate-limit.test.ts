import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));

import { createPersistentRateLimiter } from "@/features/ai/server/persistent-rate-limit";

beforeEach(() => {
  rpc.mockReset();
});

describe("createPersistentRateLimiter", () => {
  it("allows when the database returns 0 and namespaces the key", async () => {
    rpc.mockResolvedValue({ data: 0, error: null });
    const limiter = createPersistentRateLimiter({ name: "x", max: 2, windowMs: 60_000 });
    expect(await limiter.check("u1")).toEqual({ allowed: true });
    expect(rpc).toHaveBeenCalledWith("consume_rate_limit", { p_key: "x:u1", p_max: 2, p_window_seconds: 60 });
  });

  it("blocks with the wait time the database returns", async () => {
    rpc.mockResolvedValue({ data: 42, error: null });
    const limiter = createPersistentRateLimiter({ name: "x", max: 2, windowMs: 60_000 });
    expect(await limiter.check("u1")).toEqual({ allowed: false, retryAfterSeconds: 42 });
  });

  it("falls back to the in-memory limit when the database answers with an error", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    const limiter = createPersistentRateLimiter({ name: "x", max: 1, windowMs: 60_000 });
    expect((await limiter.check("u1")).allowed).toBe(true);
    expect((await limiter.check("u1")).allowed).toBe(false);
  });

  it("falls back to the in-memory limit when the call throws", async () => {
    rpc.mockImplementation(async () => {
      throw new Error("network");
    });
    const limiter = createPersistentRateLimiter({ name: "x", max: 1, windowMs: 60_000 });
    expect((await limiter.check("u2")).allowed).toBe(true);
    expect((await limiter.check("u2")).allowed).toBe(false);
  });
});
