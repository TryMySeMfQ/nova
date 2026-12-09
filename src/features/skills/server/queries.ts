import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Skill = { id: string; slug: string; name: string; category: string };

const byCategoryThenName = (a: Skill, b: Skill) =>
  a.category.localeCompare(b.category, "pt-BR") || a.name.localeCompare(b.name, "pt-BR");

/**
 * The curated skills catalog (D-73), by category and name. `null` when it cannot be read,
 * so the caller never confuses "unavailable" with "empty".
 */
export async function listSkillCatalog(): Promise<Skill[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("skills").select("id, slug, name, category");
  if (error || !data) return null;
  return (data as Skill[]).toSorted(byCategoryThenName);
}

/**
 * The tags of a profile. RLS decides visibility: visitors only get the tags of a public
 * developer profile; the owner always gets their own.
 *
 * `null` means "could not read" (for example, the table is not available yet). That is
 * different from `[]` (no tags): an editor must not be offered on `null`, because saving
 * from an empty selection would erase the real tags.
 */
export async function listProfileSkills(profileId: string): Promise<Skill[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profile_skills")
    .select("skill:skills(id, slug, name, category)")
    .eq("profile_id", profileId);
  if (error || !data) return null;
  return (data as unknown as { skill: Skill | Skill[] | null }[])
    .flatMap((row) => (Array.isArray(row.skill) ? row.skill : row.skill ? [row.skill] : []))
    .toSorted(byCategoryThenName);
}
