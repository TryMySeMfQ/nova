import "server-only";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/features/projects/schemas";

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
