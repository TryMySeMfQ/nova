import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cookieStore = {
  getAll: vi.fn(() => [{ name: "sb-test-auth-token", value: "abc" }]),
  set: vi.fn(),
};
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => cookieStore),
}));

// connection() only works inside a Next.js request scope.
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { createClient as createServerClientForRequest } from "@/lib/supabase/server";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("supabase clients", () => {
  it("browser client is created from public variables only", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const client = createBrowserClient();
    expect(client.auth).toBeDefined();
  });

  it("server client is created with the request cookies", async () => {
    const client = await createServerClientForRequest();
    expect(client.auth).toBeDefined();
  });

  it("admin client is created and does not persist a session", async () => {
    const client = createAdminClient();
    expect(client.auth).toBeDefined();
    const { data } = await client.auth.getSession();
    expect(data.session).toBeNull();
  });

  it("fails with a clear error when public variables are missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(() => createBrowserClient()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("admin client fails when the secret is missing", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(() => createAdminClient()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });
});
