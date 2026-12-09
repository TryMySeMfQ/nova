import "server-only";
import { createClient } from "@/lib/supabase/server";
import { DEVELOPERS_PAGE_SIZE } from "../filter";

export type DeveloperTag = { slug: string; name: string; category: string };

export type DeveloperRow = {
  id: string;
  display_name: string;
  bio: string | null;
  created_at: string;
  skills: DeveloperTag[];
};

type RpcRow = DeveloperRow & { total_count: number | string };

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
  return {
    items: rows.map((row) => ({
      id: row.id,
      display_name: row.display_name,
      bio: row.bio,
      created_at: row.created_at,
      skills: row.skills,
    })),
    // Every row carries the total of the whole result; an empty page has no rows to read it from.
    total: rows.length > 0 ? Number(rows[0].total_count) : 0,
  };
}
