"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom } from "@/features/identity/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { uuidSchema } from "@/features/projects/schemas";
import { challengeSchema, reasonSchema } from "./schemas";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };
const BADGE_CODE = /^[a-z0-9_]{3,40}$/;

const refresh = () => revalidatePath("/", "layout");
const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

/* ---------------------------- The signed-in developer ---------------------------- */

/** Saves the avatar choice. What is unlocked is decided by the database, never by this form. */
export async function updateAvatarAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "developer") return NOT_ALLOWED;
  const choice = (key: string) => {
    const value = text(formData, key);
    return /^[a-z]{3,10}$/.test(value) ? value : null;
  };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_avatar", { p_color: choice("color"), p_frame: choice("frame") });
  if (error) return { status: "error", message: messageForDbError(error) };
  refresh();
  return { status: "success", message: "Avatar salvo." };
}


export async function setBadgeVisibilityAction(badge: string, show: boolean): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "developer" || !BADGE_CODE.test(badge)) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_badge_visibility", { p_badge: badge, p_public: show });
  if (error) return { status: "error", message: messageForDbError(error) };
  refresh();
  return { status: "success", message: show ? "Medalha visível no seu perfil público." : "Medalha oculta do seu perfil público." };
}

/* --------------------------------- Administrators -------------------------------- */

async function adminOnly() {
  const viewer = await getViewer();
  return viewer?.staffRole === "administrator" ? viewer : null;
}

export async function createChallengeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOnly())) return NOT_ALLOWED;

  const raw = Object.fromEntries(
    ["title", "description", "condition", "target", "rewardXp", "startsAt", "endsAt"].map((key) => [key, text(formData, key)]),
  );
  const parsed = challengeSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }

  const { title, description, condition, target, rewardXp, startsAt, endsAt } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_challenge", {
    p_title: title,
    p_description: description,
    p_condition: condition,
    p_target: target,
    p_starts_at: startsAt.toISOString(),
    p_ends_at: endsAt.toISOString(),
    p_reward_xp: rewardXp,
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };

  refresh();
  return { status: "success", message: "Desafio criado." };
}

export async function endChallengeAction(challengeId: string): Promise<ActionState> {
  if (!(await adminOnly()) || !uuidSchema.safeParse(challengeId).success) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("end_challenge", { p_id: challengeId });
  if (error) return { status: "error", message: messageForDbError(error) };
  refresh();
  return { status: "success", message: "Desafio encerrado." };
}

type ReasonRpc = "reverse_xp_event" | "freeze_gamification";

async function reasonAction(
  rpc: ReasonRpc,
  targetId: string,
  formData: FormData,
  success: string,
): Promise<ActionState> {
  if (!(await adminOnly()) || !uuidSchema.safeParse(targetId).success) return NOT_ALLOWED;

  const raw = { reason: text(formData, "reason") };
  const parsed = reasonSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise o motivo.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }

  const supabase = await createClient();
  const args = rpc === "reverse_xp_event" ? { p_event: targetId, p_reason: parsed.data.reason } : { p_user: targetId, p_reason: parsed.data.reason };
  const { error } = await supabase.rpc(rpc, args as never);
  if (error) return { status: "error", message: messageForDbError(error), values: raw };

  refresh();
  return { status: "success", message: success };
}

export async function reverseXpEventAction(eventId: string, _prev: ActionState, formData: FormData) {
  return reasonAction("reverse_xp_event", eventId, formData, "XP estornado e registrado na auditoria.");
}

export async function freezeGamificationAction(userId: string, _prev: ActionState, formData: FormData) {
  return reasonAction("freeze_gamification", userId, formData, "Gamificação da conta congelada.");
}

export async function unfreezeGamificationAction(userId: string): Promise<ActionState> {
  if (!(await adminOnly()) || !uuidSchema.safeParse(userId).success) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("unfreeze_gamification", { p_user: userId });
  if (error) return { status: "error", message: messageForDbError(error) };
  refresh();
  return { status: "success", message: "Gamificação da conta liberada." };
}
