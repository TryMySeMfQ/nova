import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Availability, ExperienceLevel, WorkMode } from "@/features/identity/constants";
import { DEVELOPERS_PAGE_SIZE } from "../filter";

export type DeveloperTag = { slug: string; name: string; category: string };

export type DeveloperRow = {
  id: string;
  display_name: string;
  bio: string | null;
  created_at: string;
  skills: DeveloperTag[];
  /** Profile facts, present in the marketplace listing only. */
  headline?: string | null;
  availability?: Availability | null;
  experience_level?: ExperienceLevel | null;
  work_mode?: WorkMode | null;
  location?: string | null;
};

/** Whether a developer can be invited to the team that searched (D-79). */
export type InviteState = "available" | "invited" | "member";

export type TeamCandidate = DeveloperRow & { invite_state: InviteState };

type RpcRow = DeveloperRow & { total_count: number | string; invite_state?: InviteState };

const toRow = (row: RpcRow): DeveloperRow => ({
  id: row.id,
  display_name: row.display_name,
  bio: row.bio,
  created_at: row.created_at,
  skills: row.skills,
});

// Every row carries the total of the whole result; an empty page has no rows to read it from.
const totalOf = (rows: RpcRow[]) => (rows.length > 0 ? Number(rows[0].total_count) : 0);

/**
 * Public developers that have ALL the given tags (D-77), newest members first (D-80).
 * The database function only returns public developer profiles and is only executable by
 * signed-in users (D-78). `null` means the search could not run.
 */
export async function searchDevelopers(filters: {
  slugs: string[];
  page: number;
}): Promise<{ items: DeveloperRow[]; total: number } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_developers", {
    p_skill_slugs: filters.slugs,
    p_limit: DEVELOPERS_PAGE_SIZE,
    p_offset: (filters.page - 1) * DEVELOPERS_PAGE_SIZE,
  });
  if (error || !Array.isArray(data)) return null;

  const rows = data as RpcRow[];
  return { items: rows.map(toRow), total: totalOf(rows) };
}

/**
 * The same search for the leader of a team (D-79), telling who is already a member or has a
 * pending invitation. The database refuses anyone who does not lead the team.
 * `null` means the search could not run.
 */
export async function searchDevelopersForTeam(filters: {
  teamId: string;
  slugs: string[];
  page: number;
}): Promise<{ items: TeamCandidate[]; total: number } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_developers_for_team", {
    p_team_id: filters.teamId,
    p_skill_slugs: filters.slugs,
    p_limit: DEVELOPERS_PAGE_SIZE,
    p_offset: (filters.page - 1) * DEVELOPERS_PAGE_SIZE,
  });
  if (error || !Array.isArray(data)) return null;

  const rows = data as RpcRow[];
  return {
    items: rows.map((row) => ({ ...toRow(row), invite_state: row.invite_state ?? "available" })),
    total: totalOf(rows),
  };
}
