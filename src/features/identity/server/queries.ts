import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AccountRole, Availability, ExperienceLevel, WorkMode } from "../constants";
import { profileIdSchema } from "../schemas";

export type Profile = {
  id: string;
  role: AccountRole;
  display_name: string;
  bio: string | null;
  is_public: boolean;
  github_url: string | null;
  avatar_color: string | null;
  avatar_frame: string | null;
  created_at: string;
};

const PROFILE_COLUMNS = "id, role, display_name, bio, is_public, github_url, avatar_color, avatar_frame, created_at";

/** The signed-in user's own profile. RLS also restricts this to the owner. */
export async function getOwnProfile(userId: string): Promise<Profile | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();
  return (data as Profile | null) ?? null;
}

/**
 * A profile by id. RLS decides visibility: visitors only get public developer
 * profiles; owners also get their own.
 */
export async function getVisibleProfile(id: string): Promise<Profile | null> {
  if (!profileIdSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  return (data as Profile | null) ?? null;
}

export type CompletedProject = { project_id: string; title: string; completed_at: string; rating: number | null };

/**
 * Projects a public developer finished on Nova (title, date and the published rating only).
 * The database function returns nothing for private profiles. A failure is not fatal: the profile
 * simply shows no projects.
 */
export async function listCompletedProjects(developerId: string): Promise<CompletedProject[]> {
  if (!profileIdSchema.safeParse(developerId).success) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("developer_completed_projects", { p_developer: developerId });
  if (error) {
    console.error("[perfil] could not list completed projects");
    return [];
  }
  return (data ?? []) as CompletedProject[];
}

export type ProfessionalProfile = {
  headline: string | null;
  specialty: string | null;
  experience_level: ExperienceLevel | null;
  location: string | null;
  languages: string[] | null;
  availability: Availability | null;
  work_mode: WorkMode | null;
  linkedin_url: string | null;
  website_url: string | null;
};

/**
 * Professional fields of a developer profile (RLS decides who may read the row). Kept apart from the
 * main profile query on purpose: if it fails (for example the columns are not migrated yet) the rest
 * of the profile still works and the section is simply empty.
 */
export async function getProfessionalProfile(id: string): Promise<ProfessionalProfile | null> {
  if (!profileIdSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("headline, specialty, experience_level, location, languages, availability, work_mode, linkedin_url, website_url")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("[perfil] could not read the professional profile");
    return null;
  }
  return (data as ProfessionalProfile | null) ?? null;
}
