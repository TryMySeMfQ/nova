import "server-only";
import type { AvatarUnlocks } from "../avatar-options";
import { createClient } from "@/lib/supabase/server";
import type { ConditionKind } from "../constants";

export type Progress = {
  xp: number;
  level: number;
  level_floor: number;
  next_level_at: number | null;
  frozen: boolean;
};

export type BadgeDef = { code: string; name: string; description: string; criterion: string; icon: string };
export type MyBadge = { badge_code: string; is_public: boolean };

export type Challenge = {
  id: string;
  title: string;
  description: string;
  condition_kind: ConditionKind;
  target: number;
  starts_at: string;
  ends_at: string;
  reward_xp: number;
};
export type ChallengeView = Challenge & { progress: number; done: boolean; ended: boolean };
export type ChallengePhase = "scheduled" | "running" | "ended";
export type AdminChallenge = Challenge & { phase: ChallengePhase };

export type XpEvent = {
  id: string;
  kind: string;
  points: number;
  created_at: string;
  reversed_at: string | null;
  reversed_reason: string | null;
};

const CHALLENGE_COLUMNS = "id, title, description, condition_kind, target, starts_at, ends_at, reward_xp";

/** Recalculates and returns the caller's progress. Call it before the other reads. */
export async function getMyProgress(): Promise<Progress | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_progress");
  return error ? null : (data as Progress);
}

export async function listBadgeCatalog(): Promise<BadgeDef[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("badges").select("code, name, description, criterion, icon").order("sort_order");
  return data ?? [];
}

export async function listMyBadges(userId: string): Promise<MyBadge[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("user_badges").select("badge_code, is_public").eq("user_id", userId);
  return data ?? [];
}

/** Challenges that have started, with the caller's progress. RLS hides future ones. */
export async function listMyChallenges(): Promise<ChallengeView[]> {
  const supabase = await createClient();
  const [challenges, progress] = await Promise.all([
    supabase.from("challenges").select(CHALLENGE_COLUMNS).order("ends_at", { ascending: true }),
    supabase.rpc("my_challenge_progress"),
  ]);
  const rows = (progress.data ?? []) as { challenge_id: string; progress: number }[];
  const byId = new Map<string, number>(rows.map((row) => [row.challenge_id, row.progress]));
  const now = Date.now();
  return ((challenges.data ?? []) as Challenge[]).map((challenge) => {
    const value = byId.get(challenge.id) ?? 0;
    return { ...challenge, progress: value, done: value >= challenge.target, ended: new Date(challenge.ends_at).getTime() <= now };
  });
}

/** Badges a developer chose to show. RLS only returns them for a public developer profile. */
export async function listPublicBadges(userId: string): Promise<BadgeDef[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("user_badges")
    .select("badges(code, name, description, criterion, icon)")
    .eq("user_id", userId)
    .eq("is_public", true)
    .order("earned_at");
  return (data ?? []).flatMap((row) => (row.badges ? [row.badges as unknown as BadgeDef] : []));
}

/* ------------------------------ Administration ------------------------------ */

export async function listAllChallenges(): Promise<AdminChallenge[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("challenges").select(CHALLENGE_COLUMNS).order("starts_at", { ascending: false });
  const now = Date.now();
  const phaseOf = (challenge: Challenge): ChallengePhase => {
    if (new Date(challenge.ends_at).getTime() <= now) return "ended";
    return new Date(challenge.starts_at).getTime() > now ? "scheduled" : "running";
  };
  return ((data ?? []) as Challenge[]).map((challenge) => ({ ...challenge, phase: phaseOf(challenge) }));
}

export async function listUserXpEvents(userId: string): Promise<XpEvent[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("xp_events")
    .select("id, kind, points, created_at, reversed_at, reversed_reason")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  return data ?? [];
}

export async function getUserFreeze(userId: string): Promise<{ reason: string } | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("gamification_freezes").select("reason").eq("user_id", userId).maybeSingle();
  return data;
}

export async function getUserDisplayName(userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle();
  return data?.display_name ?? null;
}

/** What the signed-in developer has unlocked for the avatar. */
export async function getAvatarUnlocks(): Promise<AvatarUnlocks> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_avatar_unlocks");
  return error || !data ? { colors: [], frames: [] } : (data as AvatarUnlocks);
}
