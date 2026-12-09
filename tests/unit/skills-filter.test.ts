import { describe, expect, it } from "vitest";
import {
  DEVELOPERS_PAGE_SIZE,
  developersHref,
  MAX_FILTER_TAGS,
  parsePage,
  parseTagFilter,
  searchHref,
} from "@/features/skills/filter";
import type { Skill } from "@/features/skills/server/queries";

const slugs = ["react", "nodejs", "python", "docker", "figma", "sql", "go"];
const catalog: Skill[] = slugs.map((slug) => ({ id: `id-${slug}`, slug, name: slug, category: "X" }));

describe("parseTagFilter", () => {
  it("reads one tag, several tags and none", () => {
    expect(parseTagFilter("react", catalog).slugs).toEqual(["react"]);
    expect(parseTagFilter(["react", "nodejs"], catalog).slugs).toEqual(["react", "nodejs"]);
    expect(parseTagFilter(undefined, catalog)).toEqual({ slugs: [], unknown: 0, truncated: false });
    expect(parseTagFilter([], catalog).slugs).toEqual([]);
  });

  it("ignores case, spaces and empty values", () => {
    expect(parseTagFilter([" React ", "", "  "], catalog).slugs).toEqual(["react"]);
  });

  it("drops repeated tags", () => {
    expect(parseTagFilter(["react", "react", "REACT"], catalog).slugs).toEqual(["react"]);
  });

  it("drops tags that are not in the catalog and counts them", () => {
    const result = parseTagFilter(["react", "cobol", "' or 1=1 --"], catalog);
    expect(result.slugs).toEqual(["react"]);
    expect(result.unknown).toBe(2);
  });

  it("keeps only the first 5 valid tags and says it truncated", () => {
    const result = parseTagFilter(slugs, catalog);
    expect(MAX_FILTER_TAGS).toBe(5);
    expect(result.slugs).toEqual(slugs.slice(0, 5));
    expect(result.truncated).toBe(true);
    expect(parseTagFilter(slugs.slice(0, 5), catalog).truncated).toBe(false);
  });

  it("does not count unknown tags toward the limit", () => {
    const result = parseTagFilter(["x1", "x2", ...slugs.slice(0, 5)], catalog);
    expect(result.slugs).toHaveLength(5);
    expect(result.unknown).toBe(2);
    expect(result.truncated).toBe(false);
  });
});

describe("parsePage", () => {
  it("accepts positive integers and falls back to 1", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage(["2", "9"])).toBe(2);
    for (const bad of [undefined, "", "0", "-4", "abc", "NaN", "Infinity", "1e9", "99999"]) {
      expect(parsePage(bad)).toBe(1);
    }
  });

  it("rounds down decimals", () => {
    expect(parsePage("2.9")).toBe(2);
  });
});

describe("developersHref", () => {
  it("builds the directory URL with repeated tag parameters", () => {
    expect(developersHref([])).toBe("/desenvolvedores");
    expect(developersHref(["react", "nodejs"])).toBe("/desenvolvedores?tag=react&tag=nodejs");
    expect(developersHref(["react"], 3)).toBe("/desenvolvedores?tag=react&page=3");
    expect(developersHref([], 2)).toBe("/desenvolvedores?page=2");
  });

  it("leaves page 1 out and encodes unsafe characters", () => {
    expect(developersHref(["react"], 1)).toBe("/desenvolvedores?tag=react");
    expect(developersHref(["a&b=c"])).toBe("/desenvolvedores?tag=a%26b%3Dc");
  });

  it("searchHref works for any page and appends the anchor last", () => {
    expect(searchHref("/equipes/abc", ["react"], 2, "#buscar")).toBe("/equipes/abc?tag=react&page=2#buscar");
    expect(searchHref("/equipes/abc", [], 1, "#buscar")).toBe("/equipes/abc#buscar");
    expect(searchHref("/x", ["a"])).toBe("/x?tag=a");
  });

  it("uses the same page size as the spec", () => {
    expect(DEVELOPERS_PAGE_SIZE).toBe(24);
  });
});
