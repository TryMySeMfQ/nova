import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ImagePurpose, ImageStatus } from "../rules";

const SIGNED_URL_SECONDS = 60 * 60;

type PublicRow = { profile_id: string | null; team_id: string | null; purpose: string; path: string };
type PendingRow = { id: string; owner_name: string; owner_kind: string; purpose: string; path: string; created_at: string };

export const imageKey = (owner: { profileId?: string; teamId?: string }, purpose: ImagePurpose) =>
  `${owner.profileId ? `profile:${owner.profileId}` : `team:${owner.teamId}`}:${purpose}`;

/** Short-lived signed URLs, made on the server only for paths the database already authorized. */
async function signPaths(paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map();
  const { data, error } = await createAdminClient().storage.from("images").createSignedUrls(paths, SIGNED_URL_SECONDS);
  if (error || !data) return new Map();
  return new Map(data.flatMap((item) => (item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [])));
}

/** Approved images of owners that are public right now (the database checks both). Key: see `imageKey`. */
export async function getPublicImageUrls(owners: { profiles?: string[]; teams?: string[] }): Promise<Map<string, string>> {
  const profiles = owners.profiles ?? [];
  const teams = owners.teams ?? [];
  if (profiles.length === 0 && teams.length === 0) return new Map();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_image_paths", { p_profiles: profiles, p_teams: teams });
  if (error || !data) return new Map();

  const rows = data as PublicRow[];
  const signed = await signPaths(rows.map((row) => row.path));
  return new Map(
    rows.flatMap((row) => {
      const url = signed.get(row.path);
      const owner = row.profile_id ? { profileId: row.profile_id } : { teamId: row.team_id ?? undefined };
      return url ? [[imageKey(owner, row.purpose as ImagePurpose), url] as const] : [];
    }),
  );
}

export type OwnImage = { purpose: ImagePurpose; status: ImageStatus; reason: string | null; url: string | null };

/** The current user's images (or the team's, for its leader), whatever their status. RLS limits the rows. */
export async function getOwnImages(teamId?: string): Promise<OwnImage[] | null> {
  const supabase = await createClient();
  const base = supabase.from("profile_images").select("purpose, status, rejection_reason, path");
  const { data, error } = await (teamId ? base.eq("team_id", teamId) : base.is("team_id", null));
  if (error || !data) return null;

  const signed = await signPaths(data.map((row) => row.path));
  return data.map((row) => ({
    purpose: row.purpose as ImagePurpose,
    status: row.status as ImageStatus,
    reason: row.rejection_reason,
    url: signed.get(row.path) ?? null,
  }));
}

export type PendingImage = { id: string; ownerName: string; ownerKind: "profile" | "team"; purpose: ImagePurpose; createdAt: string; url: string | null };

/** Moderation queue. The database refuses anyone who is not staff with 2FA. */
export async function listPendingImages(): Promise<PendingImage[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_pending_images");
  if (error || !data) return null;

  const rows = data as PendingRow[];
  const signed = await signPaths(rows.map((row) => row.path));
  return rows.map((row) => ({
    id: row.id,
    ownerName: row.owner_name,
    ownerKind: row.owner_kind as "profile" | "team",
    purpose: row.purpose as ImagePurpose,
    createdAt: row.created_at,
    url: signed.get(row.path) ?? null,
  }));
}
