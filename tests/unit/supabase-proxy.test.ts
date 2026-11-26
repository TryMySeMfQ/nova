import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type SetAll = (
  cookies: { name: string; value: string; options: Record<string, unknown> }[],
  headers: Record<string, string>,
) => void;

let capturedSetAll: SetAll | undefined;
const getClaims = vi.fn(async () => ({ data: null, error: null }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn((_url: string, _key: string, options: { cookies: { setAll: SetAll } }) => {
    capturedSetAll = options.cookies.setAll;
    return { auth: { getClaims } };
  }),
}));

import { updateSession } from "@/lib/supabase/proxy";

const request = () => new NextRequest("http://localhost:3000/");

beforeEach(() => {
  capturedSetAll = undefined;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  getClaims.mockClear();
});

describe("updateSession (proxy)", () => {
  it("validates the session through getClaims", async () => {
    const response = await updateSession(request());
    expect(getClaims).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
  });

  it("forwards refreshed cookies together with the anti-cache headers", async () => {
    // Simulate a session refresh: the library calls setAll while validating claims.
    getClaims.mockImplementationOnce(async () => {
      capturedSetAll?.(
        [{ name: "sb-test-auth-token", value: "new-token", options: { path: "/" } }],
        { "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0" },
      );
      return { data: null, error: null };
    });

    const response = await updateSession(request());

    expect(response.cookies.get("sb-test-auth-token")?.value).toBe("new-token");
    expect(response.headers.get("Cache-Control")).toBe(
      "private, no-cache, no-store, must-revalidate, max-age=0",
    );
  });

  it("lets the request through with a warning when Supabase is not configured (non-production)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    const response = await updateSession(request());
    expect(response.status).toBe(200);
    expect(getClaims).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  it("fails loudly in production when Supabase is not configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    await expect(updateSession(request())).rejects.toThrow(/environment variables/);
  });
});
