import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getViewer = vi.fn();
vi.mock("@/features/identity/server/viewer", () => ({ getViewer: () => getViewer() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

import { setFavoriteAction } from "@/features/marketplace/actions";
import { ProfileFilterFields } from "@/features/marketplace/components/profile-filter-fields";
import { TeamCard } from "@/features/marketplace/components/team-card";
import { hasProfileFilters, listingHref, parseProfileFilters } from "@/features/marketplace/filters";
import { DeveloperCard } from "@/features/skills/components/developer-card";

const ID = "00000000-0000-4000-8000-000000000001";
const none = { availability: null, experience: null, workMode: null, location: null };

describe("parseProfileFilters", () => {
  it("reads valid values and ignores anything outside the lists", () => {
    expect(parseProfileFilters({ disponibilidade: "available", nivel: "senior", modalidade: "remote", local: " Salvador " })).toEqual({
      availability: "available", experience: "senior", workMode: "remote", location: "Salvador",
    });
    expect(parseProfileFilters({ disponibilidade: "x", nivel: ["guru"], modalidade: "'; drop", local: "  " })).toEqual(none);
    expect(parseProfileFilters({})).toEqual(none);
  });
  it("cuts the place at 80 characters and takes the first of repeated values", () => {
    expect(parseProfileFilters({ local: "a".repeat(200) }).location).toHaveLength(80);
    expect(parseProfileFilters({ nivel: ["junior", "senior"] }).experience).toBe("junior");
  });
  it("tells whether any filter is active", () => {
    expect(hasProfileFilters(none)).toBe(false);
    expect(hasProfileFilters({ ...none, location: "x" })).toBe(true);
  });
});

describe("listingHref", () => {
  it("keeps tags, filters and page, and omits page 1", () => {
    expect(listingHref("/x", [], none)).toBe("/x");
    expect(listingHref("/x", ["react"], { ...none, availability: "busy", location: "São Paulo" }, 2)).toBe(
      "/x?tag=react&disponibilidade=busy&local=S%C3%A3o+Paulo&page=2",
    );
  });
});

describe("setFavoriteAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getViewer.mockResolvedValue({ id: "c", role: "client" });
    rpc.mockResolvedValue({ data: null, error: null });
  });
  it("bookmarks through the database function and refreshes the lists", async () => {
    const result = await setFavoriteAction("team", ID, true);
    expect(rpc).toHaveBeenCalledWith("set_favorite", { p_kind: "team", p_target: ID, p_value: true });
    expect(result).toEqual({ status: "success", message: "Adicionado aos favoritos." });
    expect(revalidatePath).toHaveBeenCalledWith("/favoritos");
    expect((await setFavoriteAction("team", ID, false)).message).toBe("Removido dos favoritos.");
  });
  it("refuses developers, visitors, bad kinds and ids without calling the database", async () => {
    getViewer.mockResolvedValue({ id: "d", role: "developer" });
    expect((await setFavoriteAction("team", ID, true)).status).toBe("error");
    getViewer.mockResolvedValue(null);
    expect((await setFavoriteAction("team", ID, true)).status).toBe("error");
    getViewer.mockResolvedValue({ id: "c", role: "client" });
    expect((await setFavoriteAction("project" as "team", ID, true)).status).toBe("error");
    expect((await setFavoriteAction("team", "x", true)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("explains the limit and a profile that went private, hiding other details", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "too_many_favorites" } });
    expect((await setFavoriteAction("team", ID, true)).message).toMatch(/200/);
    rpc.mockResolvedValue({ data: null, error: { message: "target_not_found" } });
    expect((await setFavoriteAction("team", ID, true)).message).toMatch(/não está mais público/);
    rpc.mockResolvedValue({ data: null, error: { message: 'relation "x" does not exist' } });
    expect((await setFavoriteAction("team", ID, true)).message).not.toMatch(/relation/);
  });
});

describe("marketplace UI", () => {
  it("labels every filter, with 'Qualquer' as the empty choice", () => {
    render(<ProfileFilterFields filters={{ ...none, experience: "junior" }} />);
    for (const label of ["Disponibilidade", "Nível", "Modalidade", "Localização"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.getByLabelText("Nível")).toHaveValue("junior");
    expect(screen.getAllByRole("option", { name: "Qualquer" })).toHaveLength(3);
  });
  it("hides the level filter for teams", () => {
    render(<ProfileFilterFields filters={none} withExperience={false} />);
    expect(screen.queryByLabelText("Nível")).toBeNull();
  });
  it("shows the profile facts on the developer card and the team card", () => {
    render(
      <DeveloperCard
        developer={{ id: ID, display_name: "Ana", bio: null, created_at: "2026-01-01T00:00:00Z", skills: [], headline: "Back-end", availability: "available", experience_level: "senior", work_mode: "remote", location: "Salvador" }}
      />,
    );
    expect(screen.getByText("Back-end")).toBeInTheDocument();
    const facts = within(screen.getByRole("list", { name: "Perfil" })).getAllByRole("listitem");
    expect(facts.map((item) => item.textContent)).toEqual(["Disponível", "Sênior", "Remoto", "Salvador"]);
    render(
      <TeamCard
        team={{ id: ID, name: "Equipe Alfa", description: "d".repeat(200), specialties: null, availability: "busy", work_mode: null, location: null, created_at: "2026-01-01T00:00:00Z", member_count: 1, skills: [{ slug: "react", name: "React", category: "Front-end" }] }}
        footer={<button>Favoritar</button>}
      />,
    );
    expect(screen.getByRole("link", { name: "Equipe Alfa" })).toHaveAttribute("href", `/equipes/${ID}`);
    expect(screen.getByText("1 integrante")).toBeInTheDocument();
    expect(screen.getByText("React")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Favoritar" })).toBeInTheDocument();
  });
});
