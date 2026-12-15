import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getViewer = vi.fn();
vi.mock("@/features/identity/server/viewer", () => ({ getViewer: () => getViewer() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

import { PublicTeamProfile } from "@/features/teams/components/public-team";
import { TeamProfileForm } from "@/features/teams/components/team-profile-form";
import { setMyTeamVisibilityAction, setTeamSkillsAction, updateTeamProfileAction } from "@/features/teams/actions";
import { teamProfileSchema } from "@/features/teams/schemas";

const TEAM = "00000000-0000-4000-8000-000000000001";
const DESCRIPTION = "Equipe de desenvolvimento web focada em acessibilidade.";
const form = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
};

beforeEach(() => {
  vi.clearAllMocks();
  getViewer.mockResolvedValue({ id: "leader", role: "developer" });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("teamProfileSchema", () => {
  it("accepts an empty profile that stays private", () => {
    const parsed = teamProfileSchema.parse({ isPublic: false });
    expect(parsed).toMatchObject({ description: null, specialties: null, availability: null, workMode: null, location: null, isPublic: false });
  });

  it("requires a description of at least 20 characters, and always to publish", () => {
    expect(teamProfileSchema.safeParse({ isPublic: true }).success).toBe(false);
    expect(teamProfileSchema.safeParse({ isPublic: true, description: "curta demais" }).success).toBe(false);
    expect(teamProfileSchema.safeParse({ isPublic: false, description: "curta demais" }).success).toBe(false);
    expect(teamProfileSchema.safeParse({ isPublic: true, description: DESCRIPTION }).success).toBe(true);
  });

  it("limits specialties to 8 and rejects options outside the lists", () => {
    expect(teamProfileSchema.safeParse({ isPublic: false, specialties: "a1,b2,c3,d4,e5,f6,g7,h8,i9" }).success).toBe(false);
    expect(teamProfileSchema.safeParse({ isPublic: false, availability: "x", workMode: "y" }).success).toBe(false);
    expect(teamProfileSchema.parse({ isPublic: false, specialties: " A , B ,A" }).specialties).toEqual(["A", "B"]);
  });
});

describe("updateTeamProfileAction", () => {
  it("sends the normalised profile to the database function and says whether the team is public", async () => {
    const result = await updateTeamProfileAction(
      TEAM,
      { status: "idle" },
      form({ description: ` ${DESCRIPTION} `, specialties: "Front-end, Acessibilidade", availability: "available", workMode: "remote", location: "Salvador", isPublic: "on" }),
    );
    expect(rpc).toHaveBeenCalledWith("update_team_profile", {
      p_team: TEAM,
      p_description: DESCRIPTION,
      p_specialties: ["Front-end", "Acessibilidade"],
      p_availability: "available",
      p_work_mode: "remote",
      p_location: "Salvador",
      p_public: true,
    });
    expect(result).toMatchObject({ status: "success", message: "Perfil salvo. A equipe está pública." });
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("keeps a team private when the box is not ticked", async () => {
    const result = await updateTeamProfileAction(TEAM, { status: "idle" }, form({ description: DESCRIPTION }));
    expect(rpc.mock.calls[0][1].p_public).toBe(false);
    expect(result.message).toContain("continua privada");
  });

  it("refuses to publish without a description, keeps what was typed and does not call the database", async () => {
    const result = await updateTeamProfileAction(TEAM, { status: "idle" }, form({ isPublic: "on", location: "Salvador" }));
    expect(result.status).toBe("error");
    expect(result.fieldErrors?.description?.[0]).toMatch(/descrição/);
    expect(result.values?.location).toBe("Salvador");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses visitors, contractors and ids that are not UUIDs", async () => {
    getViewer.mockResolvedValue(null);
    expect((await updateTeamProfileAction(TEAM, { status: "idle" }, form({}))).status).toBe("error");
    getViewer.mockResolvedValue({ id: "c", role: "client" });
    expect((await updateTeamProfileAction(TEAM, { status: "idle" }, form({}))).status).toBe("error");
    getViewer.mockResolvedValue({ id: "leader", role: "developer" });
    expect((await updateTeamProfileAction("x", { status: "idle" }, form({}))).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("explains a database refusal with a safe message", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "forbidden", code: "42501" } });
    const result = await updateTeamProfileAction(TEAM, { status: "idle" }, form({ description: DESCRIPTION }));
    expect(result).toMatchObject({ status: "error", message: "Você não tem permissão para esta ação." });
    rpc.mockResolvedValue({ data: null, error: { message: "incomplete_team_profile", code: "23514" } });
    expect((await updateTeamProfileAction(TEAM, { status: "idle" }, form({ description: DESCRIPTION }))).message).toMatch(/descrição/);
  });
});

describe("setTeamSkillsAction and setMyTeamVisibilityAction", () => {
  it("saves the technologies and refuses more than 15 or repeated ones", async () => {
    const ids = Array.from({ length: 3 }, (_, i) => `00000000-0000-4000-8000-00000000010${i}`);
    const ok = await setTeamSkillsAction(TEAM, { status: "idle" }, (() => { const d = new FormData(); ids.forEach((id) => d.append("skillIds", id)); return d; })());
    expect(ok.status).toBe("success");
    expect(rpc).toHaveBeenCalledWith("set_team_skills", { p_team: TEAM, p_skill_ids: ids });
    rpc.mockClear();
    const dup = new FormData();
    dup.append("skillIds", ids[0]);
    dup.append("skillIds", ids[0]);
    expect((await setTeamSkillsAction(TEAM, { status: "idle" }, dup)).status).toBe("error");
    const many = new FormData();
    for (let i = 0; i < 16; i++) many.append("skillIds", `00000000-0000-4000-8000-0000000002${String(i).padStart(2, "0")}`);
    expect((await setTeamSkillsAction(TEAM, { status: "idle" }, many)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("changes only the caller's own visibility through the database function", async () => {
    const result = await setMyTeamVisibilityAction(TEAM, true);
    expect(rpc).toHaveBeenCalledWith("set_my_team_visibility", { p_team: TEAM, p_show: true });
    expect(result.status).toBe("success");
    getViewer.mockResolvedValue({ id: "c", role: "client" });
    expect((await setMyTeamVisibilityAction(TEAM, true)).status).toBe("error");
  });
});

const empty = { description: "", specialties: "", availability: "", workMode: "", location: "", isPublic: false };

describe("TeamProfileForm", () => {
  it("labels every field and starts private", () => {
    render(<TeamProfileForm action={vi.fn()} initial={empty} />);
    for (const label of ["Descrição", "Especialidades", "Disponibilidade", "Modalidade de atendimento", "Localização"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    const toggle = screen.getByRole("checkbox", { name: "Equipe pública" });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription(/Convites, propostas e dados financeiros nunca são públicos/);
  });

  it("repopulates the saved profile", () => {
    render(<TeamProfileForm action={vi.fn()} initial={{ ...empty, description: DESCRIPTION, workMode: "hybrid", isPublic: true }} />);
    expect(screen.getByLabelText("Descrição")).toHaveValue(DESCRIPTION);
    expect(screen.getByLabelText("Modalidade de atendimento")).toHaveValue("hybrid");
    expect(screen.getByRole("checkbox", { name: "Equipe pública" })).toBeChecked();
  });
});

const NO_RATING = { average: null, total: 0 };

describe("PublicTeamProfile", () => {
  const team = { id: TEAM, name: "Equipe Alfa", description: DESCRIPTION, specialties: ["Front-end"], availability: "busy" as const, work_mode: "remote" as const, location: "Salvador", created_at: "2026-12-01T00:00:00Z", member_count: 3, completed_projects: 1 };

  it("shows the published facts, the counters and the technologies as self-declared", () => {
    render(<PublicTeamProfile team={team} skills={[{ id: "1", slug: "react", name: "React", category: "Front-end" }]} members={[]} rating={NO_RATING} />);
    expect(screen.getByRole("heading", { name: "Equipe Alfa" })).toBeInTheDocument();
    expect(screen.getByText("integrantes")).toBeInTheDocument();
    expect(screen.getByText("projeto concluído na Nova")).toBeInTheDocument();
    expect(screen.getByText("Ocupado(a)")).toBeInTheDocument();
    expect(screen.getByText("React")).toBeInTheDocument();
    expect(screen.getByText(/a Nova não as verifica/)).toBeInTheDocument();
    expect(screen.getByText("Nenhum integrante escolheu aparecer publicamente.")).toBeInTheDocument();
  });

  it("lists only members who chose to, linking only public profiles", () => {
    render(
      <PublicTeamProfile
        team={team}
        skills={[]}
        members={[
          { profile_id: "a", display_name: "Ana Pública", profile_public: true },
          { profile_id: "b", display_name: "Beto Privado", profile_public: false },
        ]}
        rating={NO_RATING}
      />,
    );
    expect(screen.getByRole("link", { name: /Ana Pública/ })).toHaveAttribute("href", "/desenvolvedores/a");
    expect(screen.getByText("Beto Privado")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Beto Privado/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Tecnologias" })).toBeNull();
  });
});

describe("TeamReputation on the public profile (issue #13, D-110)", () => {
  const team = { id: TEAM, name: "Equipe Alfa", description: DESCRIPTION, specialties: null, availability: null, work_mode: null, location: null, created_at: "2026-12-01T00:00:00Z", member_count: 2, completed_projects: 2 };

  it("shows the average, the stars and the count when there are ratings", () => {
    render(<PublicTeamProfile team={team} skills={[]} members={[]} rating={{ average: 4.5, total: 6 }} />);
    expect(screen.getByRole("heading", { name: "Reputação da equipe" })).toBeInTheDocument();
    expect(screen.getByText("4,5 de 5")).toBeInTheDocument();
    expect(screen.getByText(/6 avaliações/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /estrelas?/i })).toBeInTheDocument();
  });

  it("uses the singular for one rating", () => {
    render(<PublicTeamProfile team={team} skills={[]} members={[]} rating={{ average: 5, total: 1 }} />);
    expect(screen.getByText(/1 avaliação(?!s)/)).toBeInTheDocument();
  });

  it("says 'Sem avaliações ainda' for a new team, never a zero grade", () => {
    render(<PublicTeamProfile team={team} skills={[]} members={[]} rating={NO_RATING} />);
    expect(screen.getByText("Sem avaliações ainda.")).toBeInTheDocument();
    expect(screen.queryByText(/de 5/)).toBeNull();
    expect(screen.queryByRole("img", { name: /estrelas?/i })).toBeNull();
  });

  it("explains that it is separate from each person's reputation", () => {
    render(<PublicTeamProfile team={team} skills={[]} members={[]} rating={NO_RATING} />);
    expect(screen.getByText(/separada da reputação de cada pessoa/)).toBeInTheDocument();
  });
});
