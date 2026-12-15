import { EXPERIENCE_LEVELS, type ExperienceLevel } from "@/features/identity/constants";

type Param = string | string[] | undefined;

export type ProjectFilters = {
  difficulty: ExperienceLevel | null;
  deadlineBefore: string | null;
  favoritesOnly: boolean;
};

const first = (raw: Param) => (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Reads the project filters from the URL (D-108). A value outside the lists is ignored. */
export function parseProjectFilters(params: Record<string, Param>): ProjectFilters {
  const deadline = first(params.prazo);
  return {
    difficulty: EXPERIENCE_LEVELS.find((level) => level === first(params.nivel)) ?? null,
    deadlineBefore: DATE_RE.test(deadline) ? deadline : null,
    favoritesOnly: first(params.favoritos) === "1",
  };
}

export const hasProjectFilters = (filters: ProjectFilters) =>
  filters.difficulty !== null || filters.deadlineBefore !== null || filters.favoritesOnly;

/** The URL of Explorar projetos for tags, the other filters, the search/remuneration text and a page. */
export function projectsHref(slugs: string[], filters: ProjectFilters, text: { q?: string; minText?: string }, page = 1): string {
  const search = new URLSearchParams();
  for (const slug of slugs) search.append("tag", slug);
  if (text.q) search.set("q", text.q);
  if (text.minText) search.set("min", text.minText);
  if (filters.difficulty) search.set("nivel", filters.difficulty);
  if (filters.deadlineBefore) search.set("prazo", filters.deadlineBefore);
  if (filters.favoritesOnly) search.set("favoritos", "1");
  if (page > 1) search.set("page", String(page));
  const query = search.toString();
  return query ? `/projetos?${query}` : "/projetos";
}
