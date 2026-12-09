import { beforeEach, describe, expect, it, vi } from "vitest";

const getViewer = vi.fn();
vi.mock("@/features/identity/server/viewer", () => ({ getViewer: () => getViewer() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

import { inviteToTeamByProfileAction } from "@/features/teams/actions";

const TEAM = "00000000-0000-4000-8000-000000000001";
const PROFILE = "00000000-0000-4000-8000-000000000002";

beforeEach(() => {
  vi.clearAllMocks();
  getViewer.mockResolvedValue({ id: "leader", role: "developer" });
  rpc.mockResolvedValue({ data: true, error: null });
});

describe("inviteToTeamByProfileAction", () => {
  it("invites through the database function and confirms", async () => {
    const result = await inviteToTeamByProfileAction(TEAM, PROFILE);
    expect(rpc).toHaveBeenCalledWith("invite_to_team_by_profile", { p_team_id: TEAM, p_profile_id: PROFILE });
    expect(result).toEqual({ status: "success", message: "Convite enviado. Ele vale por 7 dias." });
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("does not claim success when the database says nobody was invited", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const result = await inviteToTeamByProfileAction(TEAM, PROFILE);
    expect(result.status).toBe("error");
    expect(result.message).toContain("indisponível");
    // The page is refreshed so the stale candidate list updates.
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("does not claim success for an unexpected response", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect((await inviteToTeamByProfileAction(TEAM, PROFILE)).status).toBe("error");
  });

  it("refuses visitors and contractors without calling the database", async () => {
    getViewer.mockResolvedValue(null);
    expect((await inviteToTeamByProfileAction(TEAM, PROFILE)).status).toBe("error");
    getViewer.mockResolvedValue({ id: "c", role: "client" });
    expect((await inviteToTeamByProfileAction(TEAM, PROFILE)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses ids that are not UUIDs without calling the database", async () => {
    for (const [team, profile] of [["x", PROFILE], [TEAM, "y"], [TEAM, ""], ["' or 1=1", PROFILE]]) {
      expect((await inviteToTeamByProfileAction(team, profile)).status).toBe("error");
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("explains a full team and refuses a non-leader with safe messages", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "team_full", code: "55000" } });
    expect((await inviteToTeamByProfileAction(TEAM, PROFILE)).message).toBe(
      "A equipe já tem o número máximo de integrantes (10).",
    );
    rpc.mockResolvedValue({ data: null, error: { message: "team_not_found: secret", code: "P0002" } });
    const result = await inviteToTeamByProfileAction(TEAM, PROFILE);
    expect(result.message).toBe("Não encontramos o item solicitado.");
    expect(result.message).not.toContain("secret");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
