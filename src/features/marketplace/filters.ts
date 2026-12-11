import {
  AVAILABILITIES,
  EXPERIENCE_LEVELS,
  WORK_MODES,
  type Availability,
  type ExperienceLevel,
  type WorkMode,
} from "@/features/identity/constants";

type Param = string | string[] | undefined;

export type ProfileFilters = {
  availability: Availability | null;
  experience: ExperienceLevel | null;
  workMode: WorkMode | null;
  location: string | null;
};

const first = (raw: Param) => (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";
const oneOf = <T extends string>(options: readonly T[], raw: Param): T | null => options.find((option) => option === first(raw)) ?? null;

/** Reads the profile filters from the URL. A value outside the lists is ignored, never sent to the database. */
export function parseProfileFilters(params: Record<string, Param>): ProfileFilters {
  const location = first(params.local).slice(0, 80);
  return {
    availability: oneOf(AVAILABILITIES, params.disponibilidade),
    experience: oneOf(EXPERIENCE_LEVELS, params.nivel),
    workMode: oneOf(WORK_MODES, params.modalidade),
    location: location === "" ? null : location,
  };
}

export const hasProfileFilters = (filters: ProfileFilters) => Object.values(filters).some((value) => value !== null);

/** The URL of a listing for tags, profile filters and page. Page 1 has no `page` parameter. */
export function listingHref(path: string, slugs: string[], filters: ProfileFilters, page = 1): string {
  const search = new URLSearchParams();
  for (const slug of slugs) search.append("tag", slug);
  if (filters.availability) search.set("disponibilidade", filters.availability);
  if (filters.experience) search.set("nivel", filters.experience);
  if (filters.workMode) search.set("modalidade", filters.workMode);
  if (filters.location) search.set("local", filters.location);
  if (page > 1) search.set("page", String(page));
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}
