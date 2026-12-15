import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Availability, WorkMode } from "@/features/identity/constants";
import { uuidSchema } from "@/features/projects/schemas";
import type { Skill } from "@/features/skills/server/queries";

export type TeamSummary = { id: string; name: string; leader_id: string };
export type MyTeamOverview = TeamSummary & { availability: Availability | null; member_count: number; active_projects: number };

/**
 * Teams the developer belongs to, with the counts the dashboard shows (spec `novadev-areas.md`
 * section 5.1). RLS only returns the teams they are part of; project counts reflect only the
 * contracts this viewer can read (client or participant), per D-48.
 */
export async function listMyTeams(): Promise<MyTeamOverview[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("teams")
    .select("id, name, leader_id, availability, team_members(count)")
    .order("created_at", { ascending: false });
  const teams = (data ?? []) as unknown as (TeamSummary & { availability: Availability | null; team_members: { count: number }[] })[];
  if (teams.length === 0) return [];

  const ids = teams.map((team) => team.id);
  const { data: proposals } = await supabase.from("proposals").select("id, team_id").in("team_id", ids);
  const teamByProposal = new Map((proposals ?? []).map((row) => [row.id, row.team_id as string]));
  const proposalIds = [...teamByProposal.keys()];

  const activeByTeam = new Map<string, number>();
  if (proposalIds.length > 0) {
    const { data: contracts } = await supabase.from("contracts").select("proposal_id").in("proposal_id", proposalIds).eq("status", "active");
    for (const contract of contracts ?? []) {
      const teamId = teamByProposal.get(contract.proposal_id);
      if (teamId) activeByTeam.set(teamId, (activeByTeam.get(teamId) ?? 0) + 1);
    }
  }

  return teams.map((team) => ({
    id: team.id,
    name: team.name,
    leader_id: team.leader_id,
    availability: team.availability,
    member_count: team.team_members[0]?.count ?? 0,
    active_projects: activeByTeam.get(team.id) ?? 0,
  }));
}

export type ActiveTeamProject = { contractId: string; teamId: string; projectId: string; projectTitle: string };

/** Contracted team projects still active, for the teams dashboard. Reads only what RLS already allows the viewer. */
export async function listMyActiveTeamProjects(teamIds: string[]): Promise<ActiveTeamProject[]> {
  if (teamIds.length === 0) return [];
  const supabase = await createClient();
  const { data: proposals } = await supabase.from("proposals").select("id, team_id").in("team_id", teamIds);
  const teamByProposal = new Map((proposals ?? []).map((row) => [row.id, row.team_id as string]));
  const proposalIds = [...teamByProposal.keys()];
  if (proposalIds.length === 0) return [];

  const { data: contracts } = await supabase
    .from("contracts")
    .select("id, proposal_id, project:projects!project_id(id, title)")
    .in("proposal_id", proposalIds)
    .eq("status", "active");

  return ((contracts ?? []) as unknown as { id: string; proposal_id: string; project: { id: string; title: string } | null }[]).flatMap((contract) => {
    const teamId = teamByProposal.get(contract.proposal_id);
    if (!teamId || !contract.project) return [];
    return [{ contractId: contract.id, teamId, projectId: contract.project.id, projectTitle: contract.project.title }];
  });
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

export type MyLeadershipTransfer = {
  id: string;
  expires_at: string;
  team: { id: string; name: string } | null;
  from: { display_name: string } | null;
};

/**
 * Requests (D-109) asking the signed-in developer to take over a team. A separate query: if the table is
 * not migrated yet the page still works, just without the section.
 */
export async function listMyLeadershipTransfers(developerId: string): Promise<MyLeadershipTransfer[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_leadership_transfers")
    .select("id, expires_at, team:teams!team_id(id, name), from:profiles!from_id(display_name)")
    .eq("to_id", developerId)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as MyLeadershipTransfer[];
}

export type PendingLeadershipTransfer = { id: string; expires_at: string; to_id: string; target: { display_name: string } | null };

/** The open request of a team (visible to the leader that made it, and to the person it asks). */
export async function getPendingLeadershipTransfer(teamId: string): Promise<PendingLeadershipTransfer | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_leadership_transfers")
    .select("id, expires_at, to_id, target:profiles!to_id(display_name)")
    .eq("team_id", teamId)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  return (data ?? null) as unknown as PendingLeadershipTransfer | null;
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
