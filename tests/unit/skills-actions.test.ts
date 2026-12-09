import { beforeEach, describe, expect, it, vi } from "vitest";
import { idleState } from "@/features/identity/types";

const getViewer = vi.fn();
vi.mock("@/features/identity/server/viewer", () => ({ getViewer: () => getViewer() }));

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));

const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

import { setProfileSkillsAction } from "@/features/skills/actions";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function form(ids: string[], extra: Record<string, string> = {}) {
  const data = new FormData();
  for (const value of ids) data.append("skillIds", value);
  for (const [key, value] of Object.entries(extra)) data.set(key, value);
  return data;
}

const developer = { id: "dev-1", role: "developer" };

beforeEach(() => {
  vi.clearAllMocks();
  getViewer.mockResolvedValue(developer);
  rpc.mockResolvedValue({ error: null });
});

describe("setProfileSkillsAction", () => {
  it("asks the visitor to sign in and never calls the database", async () => {
    getViewer.mockResolvedValue(null);
    const result = await setProfileSkillsAction(idleState, form([id(1)]));
    expect(result).toMatchObject({ status: "error", message: "Sua sessão expirou. Entre novamente." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a contractor and never calls the database", async () => {
    getViewer.mockResolvedValue({ id: "client-1", role: "client" });
    const result = await setProfileSkillsAction(idleState, form([id(1)]));
    expect(result.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("saves the chosen skills through the database function", async () => {
    const result = await setProfileSkillsAction(idleState, form([id(1), id(2)]));
    expect(rpc).toHaveBeenCalledWith("set_profile_skills", { p_skill_ids: [id(1), id(2)] });
    expect(result).toEqual({ status: "success", message: "Habilidades salvas." });
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("clears the tags when nothing is chosen", async () => {
    const result = await setProfileSkillsAction(idleState, form([]));
    expect(rpc).toHaveBeenCalledWith("set_profile_skills", { p_skill_ids: [] });
    expect(result.status).toBe("success");
  });

  it("ignores any profile id or role sent by the form: identity comes from the session", async () => {
    await setProfileSkillsAction(idleState, form([id(1)], { profileId: "someone-else", role: "client" }));
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0]).toEqual(["set_profile_skills", { p_skill_ids: [id(1)] }]);
  });

  it("rejects invalid ids, repeated ids and more than 15 before reaching the database", async () => {
    for (const bad of [["react"], [id(1), id(1)], Array.from({ length: 16 }, (_, i) => id(i + 1))]) {
      const result = await setProfileSkillsAction(idleState, form(bad));
      expect(result.status).toBe("error");
      expect(result.fieldErrors?.skillIds?.length).toBeGreaterThan(0);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("shows a safe message, never the raw database error", async () => {
    rpc.mockResolvedValue({ error: { message: "invalid_skills: secret detail", code: "23514" } });
    const result = await setProfileSkillsAction(idleState, form([id(1)]));
    expect(result.status).toBe("error");
    expect(result.message).not.toContain("secret detail");
    expect(result.message).toContain("não existe mais");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("shows the generic message for an unexpected failure", async () => {
    rpc.mockResolvedValue({ error: { message: "boom" } });
    const result = await setProfileSkillsAction(idleState, form([id(1)]));
    expect(result.message).toBe("Não foi possível concluir agora. Tente novamente em instantes.");
  });
});
