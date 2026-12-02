import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CatalogSkill, SkillCatalogReader } from "../tools";

/** Escapes characters that have a meaning in LIKE patterns, so a search term is only text. */
function likeEscape(term: string): string {
  return term.replace(/[\\%_,()]/g, " ").trim();
}

/**
 * Reads the skill catalog with the SIGNED-IN USER's session, so RLS applies exactly as on the
 * site. It never uses the service-role key.
 */
export function createSkillCatalogReader(): SkillCatalogReader {
  return {
    async search({ query, category }, limit): Promise<CatalogSkill[]> {
      const supabase = await createClient();
      let request = supabase.from("skills").select("id, name, category, related").order("name").limit(limit);
      if (category) request = request.ilike("category", `%${likeEscape(category)}%`);
      if (query) {
        const term = likeEscape(query);
        if (term) request = request.or(`name.ilike.%${term}%,slug.ilike.%${term}%`);
      }
      const { data, error } = await request;
      if (error) throw new Error("catalog_unavailable");
      return (data ?? []) as CatalogSkill[];
    },
  };
}
