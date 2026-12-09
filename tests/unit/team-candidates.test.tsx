import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Skill } from "@/features/skills/server/queries";
import type { TeamCandidate } from "@/features/skills/server/search";

vi.mock("server-only", () => ({}));

class RedirectSignal extends Error {
  constructor(public readonly to: string) {
    super(`NEXT_REDIRECT:${to}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new RedirectSignal(to);
  },
}));

const listSkillCatalog = vi.fn<() => Promise<Skill[] | null>>();
vi.mock("@/features/skills/server/queries", () => ({ listSkillCatalog: () => listSkillCatalog() }));

const searchDevelopersForTeam = vi.fn<(f: { teamId: string; slugs: string[]; page: number }) => Promise<{ items: TeamCandidate[]; total: number } | null>>();
vi.mock("@/features/skills/server/search", () => ({
  searchDevelopersForTeam: (f: { teamId: string; slugs: string[]; page: number }) => searchDevelopersForTeam(f),
}));

// The button only binds the action; it never runs here.
vi.mock("@/features/teams/actions", () => ({
  inviteToTeamByProfileAction: vi.fn(async () => ({ status: "idle" })),
}));

import { TeamCandidates } from "@/features/teams/components/team-candidates";

const TEAM = "00000000-0000-4000-8000-0000000000aa";
const catalog: Skill[] = [
  { id: "1", slug: "react", name: "React", category: "Front-end" },
  { id: "2", slug: "nodejs", name: "Node.js", category: "Back-end" },
];

const candidate = (n: number, state: TeamCandidate["invite_state"]): TeamCandidate => ({
  id: `00000000-0000-4000-8000-00000000010${n}`,
  display_name: `Pessoa ${n}`,
  bio: null,
  created_at: "2026-02-01T00:00:00Z",
  skills: [{ slug: "react", name: "React", category: "Front-end" }],
  invite_state: state,
});

async function renderCandidates(searchParams: Record<string, string | string[] | undefined>, full = false) {
  render(await TeamCandidates({ teamId: TEAM, searchParams, full }));
}

beforeEach(() => {
  vi.clearAllMocks();
  listSkillCatalog.mockResolvedValue(catalog);
  searchDevelopersForTeam.mockResolvedValue({ items: [], total: 0 });
});

describe("TeamCandidates", () => {
  it("asks for a tag first and does not run a search without one", async () => {
    await renderCandidates({});
    expect(screen.getByText(/Escolha uma ou mais habilidades/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "lista de desenvolvedores" })).toHaveAttribute("href", "/desenvolvedores");
    expect(searchDevelopersForTeam).not.toHaveBeenCalled();
  });

  it("sends the form back to the team page and keeps the search anchor", async () => {
    await renderCandidates({});
    const form = screen.getByRole("search", { name: "Buscar desenvolvedores por habilidade para convidar" });
    expect(form).toHaveAttribute("action", `/equipes/${TEAM}#buscar`);
    expect(form).toHaveAttribute("method", "get");
  });

  it("searches this team with the chosen tags and the page", async () => {
    searchDevelopersForTeam.mockResolvedValue({ items: [candidate(1, "available")], total: 30 });
    await renderCandidates({ tag: ["react", "nodejs"], page: "2" });
    expect(searchDevelopersForTeam).toHaveBeenCalledWith({ teamId: TEAM, slugs: ["react", "nodejs"], page: 2 });
  });

  it("offers Convidar only to people who can be invited and labels the others", async () => {
    searchDevelopersForTeam.mockResolvedValue({
      items: [candidate(1, "available"), candidate(2, "invited"), candidate(3, "member")],
      total: 3,
    });
    await renderCandidates({ tag: "react" });

    const cards = screen.getAllByRole("listitem").filter((li) => within(li).queryByRole("link", { name: /Pessoa \d/ }));
    const card = (name: string) => cards.find((li) => within(li).queryByRole("link", { name }))!;
    expect(within(card("Pessoa 1")).getByRole("button", { name: "Convidar para a equipe" })).toBeInTheDocument();
    expect(within(card("Pessoa 2")).getByText("Convite pendente.")).toBeInTheDocument();
    expect(within(card("Pessoa 2")).queryByRole("button")).not.toBeInTheDocument();
    expect(within(card("Pessoa 3")).getByText("Já é integrante da equipe.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Convidar para a equipe" })).toHaveLength(1);
    expect(screen.getByText("3 desenvolvedores encontrados com React.")).toBeInTheDocument();
  });

  it("shows no invite buttons when the team is full, and says why (D-44)", async () => {
    searchDevelopersForTeam.mockResolvedValue({ items: [candidate(1, "available")], total: 1 });
    await renderCandidates({ tag: "react" }, true);
    expect(screen.queryByRole("button", { name: "Convidar para a equipe" })).not.toBeInTheDocument();
    expect(screen.getByText(/número máximo de integrantes e convites pendentes \(10\)/)).toBeInTheDocument();
  });

  it("shows the empty state when nobody has all the tags", async () => {
    await renderCandidates({ tag: ["react", "nodejs"] });
    expect(screen.getByText("Ninguém tem todas essas habilidades")).toBeInTheDocument();
    expect(screen.getByText("Nenhum desenvolvedor encontrado.")).toBeInTheDocument();
  });

  it("ignores unknown tags with a notice and still searches the valid ones", async () => {
    await renderCandidates({ tag: ["react", "cobol"] });
    expect(screen.getByText(/Uma habilidade do link não existe/)).toBeInTheDocument();
    expect(searchDevelopersForTeam).toHaveBeenCalledWith({ teamId: TEAM, slugs: ["react"], page: 1 });
  });

  it("with only unknown tags it behaves as no filter: no search is run", async () => {
    await renderCandidates({ tag: "cobol" });
    expect(searchDevelopersForTeam).not.toHaveBeenCalled();
    expect(screen.getByText(/Escolha uma ou mais habilidades/)).toBeInTheDocument();
  });

  it("shows an error, not an empty list, when the search fails", async () => {
    searchDevelopersForTeam.mockResolvedValue(null);
    await renderCandidates({ tag: "react" });
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível buscar desenvolvedores agora.");
    expect(screen.queryByText("Nenhum desenvolvedor encontrado.")).not.toBeInTheDocument();
  });

  it("shows an error when the catalog cannot be read", async () => {
    listSkillCatalog.mockResolvedValue(null);
    await renderCandidates({ tag: "react" });
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar as habilidades agora.");
    expect(searchDevelopersForTeam).not.toHaveBeenCalled();
  });

  it("goes back to the first page when the requested page is past the end", async () => {
    await expect(TeamCandidates({ teamId: TEAM, searchParams: { tag: "react", page: "9" }, full: false })).rejects.toMatchObject({
      to: `/equipes/${TEAM}?tag=react#buscar`,
    });
  });

  it("paginates with links that keep the tags and the anchor", async () => {
    searchDevelopersForTeam.mockResolvedValue({ items: [candidate(1, "available")], total: 60 });
    await renderCandidates({ tag: "react", page: "2" });
    expect(screen.getByText("Página 2 de 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Anterior" })).toHaveAttribute("href", `/equipes/${TEAM}?tag=react#buscar`);
    expect(screen.getByRole("link", { name: "Próxima" })).toHaveAttribute("href", `/equipes/${TEAM}?tag=react&page=3#buscar`);
  });
});
