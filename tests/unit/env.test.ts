import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublicEnv } from "@/lib/env/public";
import {
  EnvValidationError,
  parseEnv,
  publicEnvSchema,
  serverEnvSchema,
} from "@/lib/env/schema";
import { getServerEnv } from "@/lib/env/server";

const validPublic = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "anon-key-placeholder",
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("env schemas", () => {
  it("accepts valid public variables", () => {
    expect(parseEnv(publicEnvSchema, validPublic, "public")).toEqual(validPublic);
  });

  it("rejects missing, empty and malformed values", () => {
    expect(() => parseEnv(publicEnvSchema, {}, "public")).toThrow(EnvValidationError);
    expect(() =>
      parseEnv(
        publicEnvSchema,
        { NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" },
        "public",
      ),
    ).toThrow(EnvValidationError);
    expect(() =>
      parseEnv(
        publicEnvSchema,
        { ...validPublic, NEXT_PUBLIC_SUPABASE_URL: "not-a-url" },
        "public",
      ),
    ).toThrow(EnvValidationError);
  });

  it("names the failing variables in the error", () => {
    expect(() => parseEnv(serverEnvSchema, {}, "server")).toThrow(
      /SUPABASE_SERVICE_ROLE_KEY/,
    );
  });

  it("never includes variable values in the error message", () => {
    const secret = "super-secret-value-123";
    try {
      parseEnv(
        publicEnvSchema,
        { NEXT_PUBLIC_SUPABASE_URL: secret, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: secret },
        "public",
      );
      expect.unreachable("parseEnv should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      expect((error as Error).message).not.toContain(secret);
    }
  });

  it("keeps the NEXT_PUBLIC_ naming rule: public keys are prefixed, server keys are not", () => {
    for (const key of Object.keys(publicEnvSchema.shape)) {
      expect(key.startsWith("NEXT_PUBLIC_")).toBe(true);
    }
    for (const key of Object.keys(serverEnvSchema.shape)) {
      expect(key.startsWith("NEXT_PUBLIC_")).toBe(false);
    }
  });
});

describe("env accessors", () => {
  it("getPublicEnv reads and validates process.env", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", validPublic.NEXT_PUBLIC_SUPABASE_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", validPublic.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
    expect(getPublicEnv()).toEqual(validPublic);
  });

  it("getPublicEnv throws when variables are missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(() => getPublicEnv()).toThrow(EnvValidationError);
  });

  it("getServerEnv reads and validates process.env", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-placeholder");
    expect(getServerEnv()).toEqual({ SUPABASE_SERVICE_ROLE_KEY: "service-role-placeholder" });
  });

  it("getServerEnv throws when the secret is missing", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(() => getServerEnv()).toThrow(EnvValidationError);
  });
});
