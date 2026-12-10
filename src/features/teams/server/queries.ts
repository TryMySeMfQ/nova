import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Availability, WorkMode } from "@/features/identity/constants";
import { uuidSchema } from "@/features/projects/schemas";
import type { Skill } from "@/features/skills/server/queries";

export type TeamSummary = { id: string; name: string; leader_id: string };

/** Teams the developer belongs to. RLS only returns the teams they are part of. */
export async function listMyTeams(): Promise<TeamSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("teams").select("id, name, leader_id").order("created_at", { ascending: false });
  return (data ?? []) as TeamSummary[];
}

export type MyInvitation = {
  id: string;
  expires_at: string;
  team: { name: string } | null;
  inviter: { display_name: string } | null;
};

export async function listMyInvitations(developerId: string): Promise<MyInvitation[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_invitations")
    .select("id, expires_at, team:teams!team_id(name), inviter:profiles!invited_by(display_name)")
    .eq("invitee_id", developerId)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as MyInvitation[];
}

export type TeamDetail = {
  team: TeamSummary;
  members: { developer_id: string; joined_at: string; profile: { display_name: string } | null }[];
  invitations: { id: string; expires_at: string; invitee: { display_name: string } | null }[];
};

export async function getTeam(id: string): Promise<TeamDetail | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id, name, leader_id").eq("id", id).maybeSingle();
  if (!team) return null;

  const [members, invitations] = await Promise.all([
    supabase
      .from("team_members")
      .select("developer_id, joined_at, profile:profiles!developer_id(display_name)")
      .eq("team_id", id)
      .order("joined_at", { ascending: true }),
    // Only the leader can read these (RLS); members get an empty list.
    supabase
      .from("team_invitations")
      .select("id, expires_at, invitee:profiles!invitee_id(display_name)")
      .eq("team_id", id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString()),
  ]);

  return {
    team: team as TeamSummary,
    members: (members.data ?? []) as unknown as TeamDetail["members"],
    invitations: (invitations.data ?? []) as unknown as TeamDetail["invitations"],
  };
}

export type TeamProfile = {
  description: string | null;
  specialties: string[] | null;
  availability: Availability | null;
  work_mode: WorkMode | null;
  location: string | null;
  is_public: boolean;
  skills: Skill[];
  /** Whether the signed-in member chose to appear on the public page. */
  show_public: boolean;
};

/**
 * The profile fields of a team the signed-in developer belongs to (RLS). A separate query, so that if it
 * fails (for example the columns are not migrated yet) the team page still works without the section.
 */
export async function getTeamProfile(id: string, memberId: string): Promise<TeamProfile | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const [team, skills, mine] = await Promise.all([
    supabase.from("teams").select("description, specialties, availability, work_mode, location, is_public").eq("id", id).maybeSingle(),
    supabase.from("team_skills").select("skill:skills!skill_id(id, slug, name, category)").eq("team_id", id),
    supabase.from("team_members").select("show_public").eq("team_id", id).eq("developer_id", memberId).maybeSingle(),
  ]);
  if (team.error || !team.data || skills.error || mine.error || !mine.data) return null;
  const list = ((skills.data ?? []) as unknown as { skill: Skill | null }[]).flatMap((row) => (row.skill ? [row.skill] : []));
  return { ...(team.data as Omit<TeamProfile, "skills" | "show_public">), skills: list, show_public: mine.data.show_public };
}

export type PublicTeam = {
  id: string;
  name: string;
  description: string | null;
  specialties: string[] | null;
  availability: Availability | null;
  work_mode: WorkMode | null;
  location: string | null;
  created_at: string;
  member_count: number;
  completed_projects: number;
};
export type PublicTeamMember = { profile_id: string; display_name: string; profile_public: boolean };

/** What a team published, for anyone. null when the team is private, unknown or the read failed. */
export async function getPublicTeam(id: string): Promise<PublicTeam | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_team", { p_team: id });
  if (error) {
    console.error("[equipe] could not read the public team");
    return null;
  }
  return ((data ?? []) as PublicTeam[])[0] ?? null;
}

export async function listPublicTeamSkills(id: string): Promise<Skill[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_team_skills", { p_team: id });
  return error ? [] : ((data ?? []) as Skill[]);
}

export async function listPublicTeamMembers(id: string): Promise<PublicTeamMember[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_team_members", { p_team: id });
  return error ? [] : ((data ?? []) as PublicTeamMember[]);
}
