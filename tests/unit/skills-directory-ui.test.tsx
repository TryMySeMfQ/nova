import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DeveloperCard } from "@/features/skills/components/developer-card";
import { DeveloperFilter } from "@/features/skills/components/developer-filter";
import type { Skill } from "@/features/skills/server/queries";
import type { DeveloperRow } from "@/features/skills/server/search";

const catalog: Skill[] = [
  { id: "1", slug: "nodejs", name: "Node.js", category: "Back-end" },
  { id: "2", slug: "python", name: "Python", category: "Back-end" },
  { id: "3", slug: "react", name: "React", category: "Front-end" },
  { id: "4", slug: "figma", name: "Figma", category: "Design" },
];

const developer = (overrides: Partial<DeveloperRow> = {}): DeveloperRow => ({
  id: "11111111-1111-4111-8111-111111111111",
  display_name: "Alice Souza",
  bio: "Desenvolvedora front-end.",
  created_at: "2026-03-15T12:00:00Z",
  skills: [
    { slug: "react", name: "React", category: "Front-end" },
    { slug: "nodejs", name: "Node.js", category: "Back-end" },
  ],
  ...overrides,
});

describe("DeveloperCard", () => {
  it("links the name to the public profile and shows bio, tags and join date", () => {
    render(<DeveloperCard developer={developer()} />);
    expect(screen.getByRole("link", { name: "Alice Souza" })).toHaveAttribute(
      "href",
      "/desenvolvedores/11111111-1111-4111-8111-111111111111",
    );
    expect(screen.getByText("Desenvolvedora front-end.")).toBeInTheDocument();
    expect(screen.getByText(/Na Nova desde março de 2026/)).toBeInTheDocument();
    const tags = screen.getByRole("list", { name: "Habilidades" });
    expect(within(tags).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["React", "Node.js"]);
  });

  it("cuts a long bio", () => {
    render(<DeveloperCard developer={developer({ bio: "a".repeat(400) })} />);
    const text = screen.getByText(/^a+…$/).textContent!;
    expect(text.length).toBeLessThanOrEqual(161);
  });

  it("says when there is no bio and omits the tag list when there are no tags", () => {
    render(<DeveloperCard developer={developer({ bio: null, skills: [] })} />);
    expect(screen.getByText("Este perfil ainda não tem uma bio.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Habilidades" })).not.toBeInTheDocument();
  });

  it("never shows an e-mail or anything private: it has no such field to show", () => {
    const { container } = render(<DeveloperCard developer={developer()} />);
    expect(container.textContent).not.toMatch(/@/);
  });
});

describe("DeveloperFilter", () => {
  it("is a GET search form that sends the chosen tags to the directory URL", () => {
    render(<DeveloperFilter catalog={catalog} selected={[]} />);
    const form = screen.getByRole("search", { name: "Filtrar desenvolvedores por habilidade" });
    expect(form).toHaveAttribute("method", "get");
    expect(form).toHaveAttribute("action", "/desenvolvedores");
    const react = screen.getByRole("checkbox", { name: "React" });
    expect(react).toHaveAttribute("name", "tag");
    expect(react).toHaveAttribute("value", "react");
  });

  it("groups the catalog by category with every control named", () => {
    render(<DeveloperFilter catalog={catalog} selected={[]} />);
    for (const category of ["Back-end", "Front-end", "Design"]) {
      expect(screen.getByText(category)).toBeInTheDocument();
    }
    expect(screen.getAllByRole("checkbox")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Filtrar" })).toBeEnabled();
    expect(screen.getByText(/Escolha até 5 habilidades/)).toBeInTheDocument();
  });

  it("checks the selected tags, opens their categories and counts them", () => {
    render(<DeveloperFilter catalog={catalog} selected={["nodejs", "python"]} />);
    expect(screen.getByRole("checkbox", { name: "Node.js" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Python" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "React" })).not.toBeChecked();
    expect(screen.getByText(/2 selecionadas/)).toBeInTheDocument();
    const open = (name: string) => screen.getByText(name).closest("details")!.open;
    expect(open("Back-end")).toBe(true);
    expect(open("Front-end")).toBe(false);
  });

  it("offers to clear the filters only when something is selected", () => {
    const { rerender } = render(<DeveloperFilter catalog={catalog} selected={[]} />);
    expect(screen.queryByRole("link", { name: "Limpar filtros" })).not.toBeInTheDocument();
    rerender(<DeveloperFilter catalog={catalog} selected={["react"]} />);
    expect(screen.getByRole("link", { name: "Limpar filtros" })).toHaveAttribute("href", "/desenvolvedores");
  });
});
