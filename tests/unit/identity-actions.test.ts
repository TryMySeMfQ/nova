import { beforeEach, describe, expect, it, vi } from "vitest";
import { idleState } from "@/features/identity/types";

class RedirectSignal extends Error {
  constructor(public readonly to: string) {
    super(`NEXT_REDIRECT:${to}`);
  }
}

const redirect = vi.fn((to: string) => {
  throw new RedirectSignal(to);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));
vi.mock("@/lib/env/public", () => ({ getSiteUrl: () => "https://nova.test" }));

const getSessionUser = vi.fn();
vi.mock("@/features/identity/server/session", () => ({
  getSessionUser: () => getSessionUser(),
}));

const auth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
};
const eqUpdate = vi.fn();
const update = vi.fn();
const maybeSingleRole = vi.fn();
const maybeSingleUpdated = vi.fn();

const rpc = vi.fn();
const supabase = {
  auth,
  rpc: (...args: unknown[]) => rpc(...args),
  from: vi.fn(() => ({
    select: () => ({ eq: () => ({ maybeSingle: maybeSingleRole }) }),
    update: (values: unknown) => {
      update(values);
      return {
        eq: (...args: unknown[]) => {
          eqUpdate(...args);
          return { select: () => ({ maybeSingle: maybeSingleUpdated }) };
        },
      };
    },
  })),
};
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => supabase }));

import {
  requestPasswordResetAction,
  signInAction,
  signUpAction,
  updatePasswordAction,
  updateProfileAction,
} from "@/features/identity/actions";

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

const validSignUp = {
  displayName: "Ana Souza",
  email: "ana@example.com",
  password: "uma-senha-longa-123",
  role: "developer",
  ageDeclared: "on",
  termsAccepted: "on",
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.signUp.mockResolvedValue({ error: null });
  auth.signInWithPassword.mockResolvedValue({ error: null });
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  auth.updateUser.mockResolvedValue({ error: null });
  getSessionUser.mockResolvedValue({ id: "user-1", email: "ana@example.com" });
  maybeSingleRole.mockResolvedValue({ data: { role: "developer" } });
  maybeSingleUpdated.mockResolvedValue({ data: { id: "user-1" }, error: null });
  rpc.mockResolvedValue({ error: null });
});

describe("signUpAction", () => {
  it("rejects invalid input without calling Supabase and never echoes the password", async () => {
    const state = await signUpAction(idleState, form({ ...validSignUp, ageDeclared: "" }));
    expect(state.status).toBe("error");
    expect(state.fieldErrors?.ageDeclared?.[0]).toMatch(/18 anos/);
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(JSON.stringify(state)).not.toContain(validSignUp.password);
  });

  it("sends the validated metadata and a site-configured redirect URL", async () => {
    const state = await signUpAction(idleState, form(validSignUp));
    expect(state.status).toBe("success");
    expect(auth.signUp).toHaveBeenCalledTimes(1);
    const arg = auth.signUp.mock.calls[0][0];
    expect(arg.email).toBe("ana@example.com");
    expect(arg.options.data).toMatchObject({
      role: "developer",
      display_name: "Ana Souza",
      age_declared: true,
    });
    expect(arg.options.data.terms_version).toBeTruthy();
    expect(arg.options.emailRedirectTo).toMatch(/^https:\/\/nova\.test\/auth\/confirm\?next=/);
  });

  it("does not let the client choose a role outside the approved ones", async () => {
    const state = await signUpAction(idleState, form({ ...validSignUp, role: "admin" }));
    expect(state.status).toBe("error");
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("returns a friendly message on rate limiting", async () => {
    auth.signUp.mockResolvedValue({ error: { code: "over_email_send_rate_limit", status: 429 } });
    const state = await signUpAction(idleState, form(validSignUp));
    expect(state.status).toBe("error");
    expect(state.message).toMatch(/Muitas tentativas/);
  });

  it("does not leak internal error details", async () => {
    auth.signUp.mockResolvedValue({
      error: { code: "unexpected_failure", message: "Database error saving new user: secret detail" },
    });
    const state = await signUpAction(idleState, form(validSignUp));
    expect(state.status).toBe("error");
    expect(JSON.stringify(state)).not.toMatch(/secret detail|Database error/);
  });
});

describe("signInAction", () => {
  it("uses one message for unknown e-mail and wrong password", async () => {
    auth.signInWithPassword.mockResolvedValueOnce({ error: { code: "invalid_credentials" } });
    const wrongPassword = await signInAction(idleState, form({ email: "a@b.co", password: "x" }));
    auth.signInWithPassword.mockResolvedValueOnce({ error: { code: "user_not_found" } });
    const unknown = await signInAction(idleState, form({ email: "z@b.co", password: "x" }));
    expect(wrongPassword.message).toBe("E-mail ou senha incorretos.");
    expect(unknown.message).toBe(wrongPassword.message);
  });

  it("tells the user to confirm the e-mail when that is the reason", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed" } });
    const state = await signInAction(idleState, form({ email: "a@b.co", password: "x" }));
    expect(state.message).toMatch(/Confirme seu e-mail/);
  });

  it("redirects to the requested same-site page after signing in", async () => {
    await expect(
      signInAction(idleState, form({ email: "a@b.co", password: "x", next: "/desenvolvedores/abc" })),
    ).rejects.toMatchObject({ to: "/desenvolvedores/abc" });
  });

  it.each(["https://evil.example", "//evil.example", "/\\evil.example"])(
    "never redirects off-site (next=%s)",
    async (next) => {
      await expect(
        signInAction(idleState, form({ email: "a@b.co", password: "x", next })),
      ).rejects.toMatchObject({ to: "/perfil" });
    },
  );
});

describe("requestPasswordResetAction", () => {
  it("gives the same answer for any e-mail, registered or not", async () => {
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error: null });
    const registered = await requestPasswordResetAction(idleState, form({ email: "ana@example.com" }));
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error: { code: "user_not_found" } });
    const unknown = await requestPasswordResetAction(idleState, form({ email: "nao@example.com" }));
    expect(registered).toEqual(unknown);
    expect(registered.status).toBe("success");
  });

  it("builds the recovery link from the configured site URL", async () => {
    await requestPasswordResetAction(idleState, form({ email: "ana@example.com" }));
    expect(auth.resetPasswordForEmail.mock.calls[0][1].redirectTo).toMatch(
      /^https:\/\/nova\.test\/auth\/confirm\?next=/,
    );
  });
});

describe("updatePasswordAction", () => {
  it("refuses without a session", async () => {
    getSessionUser.mockResolvedValue(null);
    const state = await updatePasswordAction(
      idleState,
      form({ password: "uma-senha-longa-123", confirmPassword: "uma-senha-longa-123" }),
    );
    expect(state.status).toBe("error");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("updates the password for a valid session", async () => {
    const state = await updatePasswordAction(
      idleState,
      form({ password: "uma-senha-longa-123", confirmPassword: "uma-senha-longa-123" }),
    );
    expect(state.status).toBe("success");
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "uma-senha-longa-123" });
  });
});

describe("updateProfileAction", () => {
  it("requires a signed-in user", async () => {
    getSessionUser.mockResolvedValue(null);
    const state = await updateProfileAction(idleState, form({ displayName: "Ana", bio: "" }));
    expect(state.status).toBe("error");
    expect(update).not.toHaveBeenCalled();
  });

  it("always updates the session user's row, ignoring any id sent by the client", async () => {
    await updateProfileAction(
      idleState,
      form({ displayName: "Ana", bio: "oi", isPublic: "on", id: "someone-else", role: "client" }),
    );
    expect(eqUpdate).toHaveBeenCalledWith("id", "user-1");
    const sent = update.mock.calls[0][0];
    expect(Object.keys(sent).sort()).toEqual([
      "availability",
      "bio",
      "display_name",
      "experience_level",
      "github_url",
      "headline",
      "is_public",
      "languages",
      "linkedin_url",
      "location",
      "specialty",
      "website_url",
      "work_mode",
    ]);
  });

  it("saves the professional fields for developers, normalised, and empty ones as null", async () => {
    await updateProfileAction(
      idleState,
      form({
        displayName: "Ana",
        bio: "",
        headline: "  Dev front-end ",
        experienceLevel: "junior",
        languages: "Português, Inglês, português ,",
        linkedinUrl: "linkedin.com/in/ana-souza",
        websiteUrl: "ana.dev.br",
      }),
    );
    const sent = update.mock.calls[0][0];
    expect(sent).toMatchObject({
      headline: "Dev front-end",
      experience_level: "junior",
      languages: ["Português", "Inglês", "português"],
      linkedin_url: "https://www.linkedin.com/in/ana-souza",
      website_url: "https://ana.dev.br",
      specialty: null,
      availability: null,
    });
  });

  it("never writes professional fields for a client; writes the company fields instead", async () => {
    maybeSingleRole.mockResolvedValue({ data: { role: "client" } });
    await updateProfileAction(idleState, form({ displayName: "Empresa X", bio: "", headline: "CEO" }));
    expect(Object.keys(update.mock.calls[0][0]).sort()).toEqual([
      "bio",
      "company_size",
      "display_name",
      "founded_year",
      "github_url",
      "is_public",
      "linkedin_url",
      "location",
      "sector",
      "website_url",
    ]);
    expect(update.mock.calls[0][0]).not.toHaveProperty("headline");
  });

  it("lets a company publish its profile (D-85)", async () => {
    maybeSingleRole.mockResolvedValue({ data: { role: "client" } });
    await updateProfileAction(idleState, form({ displayName: "Empresa X", bio: "", isPublic: "on" }));
    expect(update.mock.calls[0][0].is_public).toBe(true);
  });

  it("saves the company facts normalised and the contact through its own function, private by default", async () => {
    maybeSingleRole.mockResolvedValue({ data: { role: "client" } });
    await updateProfileAction(
      idleState,
      form({
        displayName: "Empresa X",
        bio: "",
        sector: " Logística ",
        foundedYear: "2012",
        companySize: "11-50",
        websiteUrl: "empresax.com.br",
        linkedinUrl: "linkedin.com/company/empresa-x",
        contactEmail: " Contato@EmpresaX.com.br ",
        contactPhone: "+55 71 99999-0000",
      }),
    );
    expect(update.mock.calls[0][0]).toMatchObject({
      sector: "Logística",
      founded_year: 2012,
      company_size: "11-50",
      website_url: "https://empresax.com.br",
      linkedin_url: "https://www.linkedin.com/company/empresa-x",
      location: null,
    });
    expect(rpc).toHaveBeenCalledWith("set_company_contact", {
      p_email: "contato@empresax.com.br",
      p_phone: "+55 71 99999-0000",
      p_public: false,
    });
  });

  it("publishes the contact only when the box is ticked", async () => {
    maybeSingleRole.mockResolvedValue({ data: { role: "client" } });
    await updateProfileAction(idleState, form({ displayName: "Empresa X", bio: "", contactEmail: "a@b.com", contactPublic: "on" }));
    expect(rpc.mock.calls[0][1].p_public).toBe(true);
  });

  it("refuses an invalid company value, keeps what was typed and writes nothing", async () => {
    maybeSingleRole.mockResolvedValue({ data: { role: "client" } });
    const state = await updateProfileAction(
      idleState,
      form({
        displayName: "Empresa X",
        bio: "",
        foundedYear: "3000",
        companySize: "gigante",
        linkedinUrl: "https://www.linkedin.com/in/uma-pessoa",
        contactEmail: "sem-arroba",
        contactPhone: "abc",
      }),
    );
    expect(state.status).toBe("error");
    expect(Object.keys(state.fieldErrors ?? {}).sort()).toEqual(["companySize", "contactEmail", "contactPhone", "foundedYear", "linkedinUrl"]);
    expect(state.values?.contactEmail).toBe("sem-arroba");
    expect(update).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports an error when the contact could not be saved", async () => {
    maybeSingleRole.mockResolvedValue({ data: { role: "client" } });
    rpc.mockResolvedValue({ error: { message: "boom" } });
    const state = await updateProfileAction(idleState, form({ displayName: "Empresa X", bio: "" }));
    expect(state.status).toBe("error");
  });

  it("does not touch the contact function for a developer", async () => {
    await updateProfileAction(idleState, form({ displayName: "Ana", bio: "" }));
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses invalid professional values and keeps what the person typed", async () => {
    const state = await updateProfileAction(
      idleState,
      form({ displayName: "Ana", bio: "", experienceLevel: "guru", linkedinUrl: "https://evil.example/in/x", websiteUrl: "javascript:alert(1)" }),
    );
    expect(state.status).toBe("error");
    expect(Object.keys(state.fieldErrors ?? {}).sort()).toEqual(["experienceLevel", "linkedinUrl", "websiteUrl"]);
    expect(state.values?.linkedinUrl).toBe("https://evil.example/in/x");
    expect(update).not.toHaveBeenCalled();
  });

  it("lets developers publish their profile", async () => {
    await updateProfileAction(idleState, form({ displayName: "Ana", bio: "", isPublic: "on" }));
    expect(update.mock.calls[0][0].is_public).toBe(true);
  });

  it("validates the bio length", async () => {
    const state = await updateProfileAction(
      idleState,
      form({ displayName: "Ana", bio: "x".repeat(501) }),
    );
    expect(state.status).toBe("error");
    expect(state.fieldErrors?.bio).toBeDefined();
    expect(update).not.toHaveBeenCalled();
  });

  it("reports an error when no row was updated", async () => {
    maybeSingleUpdated.mockResolvedValue({ data: null, error: null });
    const state = await updateProfileAction(idleState, form({ displayName: "Ana", bio: "" }));
    expect(state.status).toBe("error");
  });
});
