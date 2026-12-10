import { describe, expect, it } from "vitest";
import {
  fieldErrorsFrom,
  profileSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/features/identity/schemas";

const validSignUp = {
  displayName: "Ana Souza",
  email: "ana@example.com",
  password: "uma-senha-longa-123",
  role: "developer",
  ageDeclared: true,
  termsAccepted: true,
};

describe("signUpSchema", () => {
  it("accepts a valid sign-up", () => {
    expect(signUpSchema.safeParse(validSignUp).success).toBe(true);
  });

  it("normalizes the e-mail (trim and lowercase)", () => {
    const result = signUpSchema.parse({ ...validSignUp, email: "  Ana@Example.COM " });
    expect(result.email).toBe("ana@example.com");
  });

  it("requires the 18+ declaration", () => {
    const result = signUpSchema.safeParse({ ...validSignUp, ageDeclared: false });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFrom(result.error).ageDeclared?.[0]).toMatch(/18 anos/);
    }
  });

  it("requires accepting the terms", () => {
    expect(signUpSchema.safeParse({ ...validSignUp, termsAccepted: false }).success).toBe(false);
  });

  it.each(["admin", "moderator", "", "DEVELOPER"])("rejects the role %j", (role) => {
    expect(signUpSchema.safeParse({ ...validSignUp, role }).success).toBe(false);
  });

  it("accepts both approved roles", () => {
    for (const role of ["developer", "client"]) {
      expect(signUpSchema.safeParse({ ...validSignUp, role }).success).toBe(true);
    }
  });

  it("rejects short and over-long passwords", () => {
    expect(signUpSchema.safeParse({ ...validSignUp, password: "curta" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...validSignUp, password: "a".repeat(73) }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...validSignUp, password: "a".repeat(72) }).success).toBe(true);
  });

  it("rejects invalid e-mails and short names", () => {
    expect(signUpSchema.safeParse({ ...validSignUp, email: "sem-arroba" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...validSignUp, displayName: "A" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...validSignUp, displayName: "x".repeat(81) }).success).toBe(false);
  });
});

describe("signInSchema", () => {
  it("requires e-mail and password", () => {
    expect(signInSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
    expect(signInSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
    expect(signInSchema.safeParse({ email: "", password: "x" }).success).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("requires matching passwords", () => {
    const ok = resetPasswordSchema.safeParse({
      password: "uma-senha-longa-123",
      confirmPassword: "uma-senha-longa-123",
    });
    expect(ok.success).toBe(true);

    const mismatch = resetPasswordSchema.safeParse({
      password: "uma-senha-longa-123",
      confirmPassword: "outra-senha-longa-123",
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(fieldErrorsFrom(mismatch.error).confirmPassword?.[0]).toMatch(/não coincidem/);
    }
  });
});

describe("profileSchema", () => {
  it("turns an empty bio into null", () => {
    const result = profileSchema.parse({ displayName: "Ana", bio: "   ", isPublic: true });
    expect(result.bio).toBeNull();
  });

  it("limits the bio to 500 characters", () => {
    expect(profileSchema.safeParse({ displayName: "Ana", bio: "x".repeat(500), isPublic: true }).success).toBe(true);
    expect(profileSchema.safeParse({ displayName: "Ana", bio: "x".repeat(501), isPublic: true }).success).toBe(false);
  });

  it("normalises the GitHub field to the account address, or null when empty", () => {
    const parse = (githubUrl?: string) => profileSchema.parse({ displayName: "Ana", bio: "", isPublic: true, githubUrl }).githubUrl;
    expect(parse()).toBeNull();
    expect(parse("  ")).toBeNull();
    for (const ok of ["TryMySeMfQ", "@TryMySeMfQ", "github.com/TryMySeMfQ", "https://github.com/TryMySeMfQ/", "https://www.github.com/TryMySeMfQ"]) {
      expect(parse(ok)).toBe("https://github.com/TryMySeMfQ");
    }
  });

  it("refuses other hosts, repository paths and unsafe values in the GitHub field", () => {
    for (const bad of ["https://gitlab.com/ana", "github.com/ana/repo", "http://github.com/ana", "javascript:alert(1)", "-ana", "ana-", "a b", "x".repeat(40)]) {
      const result = profileSchema.safeParse({ displayName: "Ana", bio: "", isPublic: true, githubUrl: bad });
      expect(result.success, bad).toBe(false);
    }
  });
});
