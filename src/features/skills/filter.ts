import type { Skill } from "./server/queries";

/** Most tags one search can combine. The database function enforces the same limit. */
export const MAX_FILTER_TAGS = 5;
/** Developers per page in the directory (spec: 24; the database caps a page at 48). */
export const DEVELOPERS_PAGE_SIZE = 24;

type Param = string | string[] | undefined;

/**
 * Reads the tag filter from the URL (`?tag=react&tag=nodejs`).
 * - Repeated values and values that are not in the catalog are dropped (the latter are counted
 *   in `unknown`, so the page can say so instead of failing).
 * - Only the first {@link MAX_FILTER_TAGS} valid tags are used (`truncated` tells when more came).
 */
export function parseTagFilter(raw: Param, catalog: Skill[]) {
  const asked = (Array.isArray(raw) ? raw : raw === undefined ? [] : [raw])
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value !== "");
  const known = new Set(catalog.map((skill) => skill.slug));

  const valid: string[] = [];
  let unknown = 0;
  for (const slug of asked) {
    if (valid.includes(slug)) continue;
    if (known.has(slug)) valid.push(slug);
    else unknown += 1;
  }
  return {
    slugs: valid.slice(0, MAX_FILTER_TAGS),
    unknown,
    truncated: valid.length > MAX_FILTER_TAGS,
  };
}

/** A positive page number from the URL; anything else is page 1. */
export function parsePage(raw: Param): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const page = Math.floor(Number(value));
  return Number.isFinite(page) && page >= 1 && page <= 10_000 ? page : 1;
}

/**
 * The URL of a page that searches by tag: `path`, the tags and the page, then `hash` (for
 * example "#buscar"). Page 1 has no `page` parameter.
 */
export function searchHref(path: string, slugs: string[], page = 1, hash = ""): string {
  const search = new URLSearchParams();
  for (const slug of slugs) search.append("tag", slug);
  if (page > 1) search.set("page", String(page));
  const query = search.toString();
  return `${path}${query ? `?${query}` : ""}${hash}`;
}

/** The directory URL for a filter and page. */
export const developersHref = (slugs: string[], page = 1): string => searchHref("/desenvolvedores", slugs, page);
