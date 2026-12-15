import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Availability, ExperienceLevel, WorkMode } from "@/features/identity/constants";
import { DEVELOPERS_PAGE_SIZE } from "@/features/skills/filter";
import type { DeveloperTag } from "@/features/skills/server/search";
import type { ProfileFilters } from "../filters";

export type MarketplaceDeveloper = {
  id: string;
  display_name: string;
  bio: string | null;
  created_at: string;
  skills: DeveloperTag[];
  headline: string | null;
  availability: Availability | null;
  experience_level: ExperienceLevel | null;
  work_mode: WorkMode | null;
  location: string | null;
};

export type MarketplaceTeam = {
  id: string;
  name: string;
  description: string;
  specialties: string[] | null;
  availability: Availability | null;
  work_mode: WorkMode | null;
  location: string | null;
  created_at: string;
  member_count: number;
  skills: DeveloperTag[];
};

type Page<T> = { items: T[]; total: number } | null;
const totalOf = (rows: { total_count: number | string }[]) => (rows.length > 0 ? Number(rows[0].total_count) : 0);

/** Public developers: all the tags (D-77) plus the profile filters. `null` means the search could not run. */
export async function searchDevelopersFiltered(args: { slugs: string[]; filters: ProfileFilters; page: number }): Promise<Page<MarketplaceDeveloper>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_developers_filtered", {
    p_skill_slugs: args.slugs,
    p_availability: args.filters.availability,
    p_experience: args.filters.experience,
    p_work_mode: args.filters.workMode,
    p_location: args.filters.location,
    p_limit: DEVELOPERS_PAGE_SIZE,
    p_offset: (args.page - 1) * DEVELOPERS_PAGE_SIZE,
  });
  if (error || !Array.isArray(data)) return null;
  const rows = data as (MarketplaceDeveloper & { total_count: number | string })[];
  return { items: rows, total: totalOf(rows) };
}

/** Teams that published their profile (D-86). `null` means the search could not run. */
export async function searchTeams(args: { slugs: string[]; filters: ProfileFilters; page: number }): Promise<Page<MarketplaceTeam>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_public_teams", {
    p_skill_slugs: args.slugs,
    p_availability: args.filters.availability,
    p_work_mode: args.filters.workMode,
    p_location: args.filters.location,
    p_limit: DEVELOPERS_PAGE_SIZE,
    p_offset: (args.page - 1) * DEVELOPERS_PAGE_SIZE,
  });
  if (error || !Array.isArray(data)) return null;
  const rows = data as (MarketplaceTeam & { total_count: number | string })[];
  return { items: rows, total: totalOf(rows) };
}

export type Favorite = { kind: "developer" | "team" | "project"; id: string; name: string; summary: string | null; availability: Availability | null; created_at: string };

/** The signed-in account's bookmarks that are still public/published. `null` means the list could not be read. */
export async function listMyFavorites(): Promise<Favorite[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_my_favorites");
  if (error || !Array.isArray(data)) return null;
  return data as Favorite[];
}

/** Keys (`developer:<id>`, `team:<id>`, `project:<id>`) already bookmarked by the signed-in account. */
export async function favoriteKeys(): Promise<Set<string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("favorites").select("kind, target_id");
  return new Set((data ?? []).map((row) => `${row.kind}:${row.target_id}`));
}

export type InvitationStatus = "pending" | "accepted" | "declined" | "cancelled";

export type ReceivedInvitation = {
  id: string;
  project_id: string;
  project_title: string;
  project_status: string;
  company_name: string;
  message: string | null;
  status: InvitationStatus;
  created_at: string;
  target_kind: "developer" | "team";
  team_name: string | null;
};

/** Invitations to the developer, or to teams they lead. `null` means the list could not be read. */
export async function listMyProjectInvitations(): Promise<ReceivedInvitation[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_my_project_invitations");
  if (error || !Array.isArray(data)) return null;
  return data as ReceivedInvitation[];
}

export type SentInvitation = { id: string; target_kind: "developer" | "team"; target_id: string; target_name: string | null; message: string | null; status: InvitationStatus; created_at: string };

/** Invitations a company sent for one of its projects. Empty when the list could not be read. */
export async function listProjectInvitations(projectId: string): Promise<SentInvitation[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("list_project_invitations", { p_project: projectId });
  return Array.isArray(data) ? (data as SentInvitation[]) : [];
}
