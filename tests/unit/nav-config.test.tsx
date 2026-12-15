import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { getNavItems, isActivePath } from "@/components/layout/nav-config";

vi.mock("next/navigation", () => ({ usePathname: () => "/projetos" }));

function routes(dir: string, base = ""): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return routes(full, `${base}/${name}`);
    return name === "page.tsx" ? [base || "/"] : [];
  });
}
const existing = new Set(routes(join(process.cwd(), "src/app")));

describe("getNavItems", () => {
  it("only points to pages that exist", () => {
    for (const role of ["developer", "client"] as const) {
      for (const item of getNavItems(role, "administrator")) expect(existing.has(item.href), item.href).toBe(true);
    }
  });

  it("shows work areas by role", () => {
    const dev = getNavItems("developer", null).map((i) => i.href);
    const client = getNavItems("client", null).map((i) => i.href);
    expect(dev).toEqual(expect.arrayContaining(["/painel", "/projetos", "/minhas-propostas", "/equipes", "/progresso"]));
    expect(client).toContain("/meus-projetos");
    for (const href of ["/painel", "/projetos", "/minhas-propostas", "/equipes", "/progresso"]) expect(client).not.toContain(href);
    expect(dev).not.toContain("/meus-projetos");
  });

  it("shows moderation only to staff", () => {
    expect(getNavItems("client", null).map((i) => i.href)).not.toContain("/moderacao");
    expect(getNavItems("client", "moderator").map((i) => i.href)).toContain("/moderacao");
  });

  it("staff sees only moderation, not the marketplace nav of the account underneath", () => {
    const items = getNavItems("developer", "moderator").map((i) => i.href);
    expect(items).not.toContain("/projetos");
    expect(items).not.toContain("/contratacoes");
    expect(items).toContain("/moderacao");
    expect(items).toContain("/moderacao/denuncias");
  });

  it("admin-only items appear only for an administrator", () => {
    expect(getNavItems("client", "moderator").map((i) => i.href)).not.toContain("/admin/auditoria");
    expect(getNavItems("client", "administrator").map((i) => i.href)).toContain("/admin/auditoria");
  });
});

describe("isActivePath", () => {
  it("matches the page and its children, not look-alikes", () => {
    expect(isActivePath("/projetos", "/projetos")).toBe(true);
    expect(isActivePath("/projetos/abc", "/projetos")).toBe(true);
    expect(isActivePath("/projetos-x", "/projetos")).toBe(false);
  });
});

describe("Breadcrumbs", () => {
  it("links the ancestors and marks the current page", () => {
    render(<Breadcrumbs items={[{ label: "Projetos", href: "/projetos" }, { label: "Meu projeto" }]} />);
    expect(screen.getByRole("link", { name: "Projetos" })).toHaveAttribute("href", "/projetos");
    expect(screen.getByText("Meu projeto")).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Meu projeto" })).toBeNull();
  });
});
