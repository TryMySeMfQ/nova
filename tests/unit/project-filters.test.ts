import { describe, expect, it } from "vitest";
import { hasProjectFilters, parseProjectFilters, projectsHref } from "@/features/projects/filters";

describe("parseProjectFilters (D-108)", () => {
  it("reads a known difficulty, a valid date and the favorites flag", () => {
    const filters = parseProjectFilters({ nivel: "mid", prazo: "2027-01-10", favoritos: "1" });
    expect(filters).toEqual({ difficulty: "mid", deadlineBefore: "2027-01-10", favoritesOnly: true });
  });

  it("defaults to no filter when params are absent", () => {
    expect(parseProjectFilters({})).toEqual({ difficulty: null, deadlineBefore: null, favoritesOnly: false });
  });

  it("ignores an unknown difficulty and a malformed date", () => {
    expect(parseProjectFilters({ nivel: "guru" }).difficulty).toBeNull();
    expect(parseProjectFilters({ prazo: "10/01/2027" }).deadlineBefore).toBeNull();
    expect(parseProjectFilters({ prazo: "2027-13-99" }).deadlineBefore).toBe("2027-13-99"); // shape only, not a real calendar check
  });

  it("only '1' turns favoritesOnly on", () => {
    expect(parseProjectFilters({ favoritos: "true" }).favoritesOnly).toBe(false);
    expect(parseProjectFilters({ favoritos: "1" }).favoritesOnly).toBe(true);
  });
});

describe("hasProjectFilters", () => {
  it("is false only when every filter is empty", () => {
    expect(hasProjectFilters({ difficulty: null, deadlineBefore: null, favoritesOnly: false })).toBe(false);
    expect(hasProjectFilters({ difficulty: "mid", deadlineBefore: null, favoritesOnly: false })).toBe(true);
    expect(hasProjectFilters({ difficulty: null, deadlineBefore: "2027-01-10", favoritesOnly: false })).toBe(true);
    expect(hasProjectFilters({ difficulty: null, deadlineBefore: null, favoritesOnly: true })).toBe(true);
  });
});

describe("projectsHref", () => {
  it("builds a plain path with no filters", () => {
    expect(projectsHref([], { difficulty: null, deadlineBefore: null, favoritesOnly: false }, {})).toBe("/projetos");
  });

  it("carries tags, text search, filters and page together", () => {
    const href = projectsHref(
      ["react", "nodejs"],
      { difficulty: "senior", deadlineBefore: "2027-01-10", favoritesOnly: true },
      { q: "loja", minText: "1000" },
      2,
    );
    const url = new URL(href, "https://example.com");
    expect(url.pathname).toBe("/projetos");
    expect(url.searchParams.getAll("tag")).toEqual(["react", "nodejs"]);
    expect(url.searchParams.get("q")).toBe("loja");
    expect(url.searchParams.get("min")).toBe("1000");
    expect(url.searchParams.get("nivel")).toBe("senior");
    expect(url.searchParams.get("prazo")).toBe("2027-01-10");
    expect(url.searchParams.get("favoritos")).toBe("1");
    expect(url.searchParams.get("page")).toBe("2");
  });

  it("omits page=1", () => {
    const href = projectsHref([], { difficulty: null, deadlineBefore: null, favoritesOnly: false }, {}, 1);
    expect(href).toBe("/projetos");
  });
});
