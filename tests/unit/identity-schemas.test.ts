import { describe, expect, it } from "vitest";
import {
  companySchema,
  fieldErrorsFrom,
  normalizeLinkedinCompanyUrl,
  normalizeLinkedinUrl,
  normalizeWebsiteUrl,
  professionalSchema,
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

describe("normalizeLinkedinUrl", () => {
  it.each([
    ["ana-souza", "https://www.linkedin.com/in/ana-souza"],
    ["linkedin.com/in/ana-souza/", "https://www.linkedin.com/in/ana-souza"],
    ["https://br.linkedin.com/in/ana-souza", "https://www.linkedin.com/in/ana-souza"],
    ["  ", null],
  ])("accepts %j", (input, expected) => expect(normalizeLinkedinUrl(input)).toBe(expected));

  it.each(["https://evil.example/in/ana", "linkedin.com/company/x", "ab", "linkedin.com/in/a/b", "javascript:alert(1)"])(
    "refuses %j",
    (input) => expect(normalizeLinkedinUrl(input)).toBeUndefined(),
  );
});

describe("normalizeWebsiteUrl", () => {
  it.each([
    ["ana.dev.br", "https://ana.dev.br"],
    ["http://ana.dev.br/portfolio", "http://ana.dev.br/portfolio"],
    ["", null],
  ])("accepts %j", (input, expected) => expect(normalizeWebsiteUrl(input)).toBe(expected));

  it.each(["javascript:alert(1)", "ftp://ana.dev.br", "sem espaço.com", "localhost", `https://a.com/${"x".repeat(200)}`])(
    "refuses %j",
    (input) => expect(normalizeWebsiteUrl(input)).toBeUndefined(),
  );
});

describe("professionalSchema", () => {
  it("treats an empty form as nothing informed", () => {
    const result = professionalSchema.parse({});
    expect(Object.values(result).every((value) => value === null)).toBe(true);
  });

  it("limits languages to 8 and each to 30 characters", () => {
    expect(professionalSchema.safeParse({ languages: "a1,b2,c3,d4,e5,f6,g7,h8,i9" }).success).toBe(false);
    expect(professionalSchema.safeParse({ languages: "x".repeat(31) }).success).toBe(false);
    expect(professionalSchema.parse({ languages: "PT, EN" }).languages).toEqual(["PT", "EN"]);
  });

  it("rejects levels, availability and work modes outside the lists", () => {
    const result = professionalSchema.safeParse({ experienceLevel: "x", availability: "y", workMode: "z" });
    expect(result.success).toBe(false);
    expect(result.error && Object.keys(fieldErrorsFrom(result.error)).sort()).toEqual(["availability", "experienceLevel", "workMode"]);
  });
});

describe("normalizeLinkedinCompanyUrl", () => {
  it.each([
    ["empresa-x", "https://www.linkedin.com/company/empresa-x"],
    ["linkedin.com/company/empresa-x/", "https://www.linkedin.com/company/empresa-x"],
    ["https://br.linkedin.com/company/empresa-x", "https://www.linkedin.com/company/empresa-x"],
    ["", null],
  ])("accepts %j", (input, expected) => expect(normalizeLinkedinCompanyUrl(input)).toBe(expected));

  it.each(["linkedin.com/in/alguem", "https://evil.example/company/x1y2", "ab", "linkedin.com/company/a/b"])(
    "refuses %j (a person page or another host is not a company)",
    (input) => expect(normalizeLinkedinCompanyUrl(input)).toBeUndefined(),
  );
});

describe("companySchema", () => {
  it("treats an empty form as nothing informed and the contact as private", () => {
    const result = companySchema.parse({});
    expect(result.contactPublic).toBe(false);
    expect(Object.entries(result).filter(([key]) => key !== "contactPublic").every(([, value]) => value === null)).toBe(true);
  });

  it("limits the founding year to 1800 until this year", () => {
    expect(companySchema.safeParse({ foundedYear: "1799" }).success).toBe(false);
    expect(companySchema.safeParse({ foundedYear: String(new Date().getFullYear() + 1) }).success).toBe(false);
    expect(companySchema.safeParse({ foundedYear: "20x5" }).success).toBe(false);
    expect(companySchema.parse({ foundedYear: String(new Date().getFullYear()) }).foundedYear).toBe(new Date().getFullYear());
  });

  it("validates the contact", () => {
    expect(companySchema.safeParse({ contactEmail: "sem-arroba" }).success).toBe(false);
    expect(companySchema.safeParse({ contactPhone: "123" }).success).toBe(false);
    expect(companySchema.parse({ contactEmail: " A@B.com ", contactPhone: "+55 (71) 3000-0000" })).toMatchObject({
      contactEmail: "a@b.com",
      contactPhone: "+55 (71) 3000-0000",
    });
  });
});
