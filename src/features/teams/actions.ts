"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom } from "@/features/identity/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { proposalSchema, uuidSchema } from "@/features/projects/schemas";
import { createTeamSchema, inviteSchema } from "./schemas";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}
function refresh() {
  revalidatePath("/", "layout");
}

export async function createTeamAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "developer") return NOT_ALLOWED;

  const raw = { name: text(formData, "name") };
  const parsed = createTeamSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise o nome.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_team", { p_name: parsed.data.name });
  if (error || !data) return { status: "error", message: messageForDbError(error), values: raw };
  refresh();
  redirect(`/equipes/${data}`);
}

export async function inviteToTeamAction(teamId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "developer" || !uuidSchema.safeParse(teamId).success) return NOT_ALLOWED;

  const raw = { email: text(formData, "email") };
  const parsed = inviteSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise o e-mail.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("invite_to_team", { p_team_id: teamId, p_email: parsed.data.email });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };
  refresh();
  // Same answer whether or not the e-mail has an account (no account enumeration).
  return {
    status: "success",
    message: "Se existir uma conta de desenvolvedor com este e-mail, o convite foi enviado. Ele vale por 7 dias.",
  };
}

/**
 * Invites a developer found through the tag search (D-79). Only the leader can (the database
 * checks it), and only public developers are eligible. The database says whether an invitation
 * is pending; it never says why a person was not eligible (D-45).
 */
export async function inviteToTeamByProfileAction(teamId: string, profileId: string): Promise<ActionState> {
  const viewer = await getViewer();
  if (
    !viewer ||
    viewer.role !== "developer" ||
    !uuidSchema.safeParse(teamId).success ||
    !uuidSchema.safeParse(profileId).success
  ) {
    return NOT_ALLOWED;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("invite_to_team_by_profile", {
    p_team_id: teamId,
    p_profile_id: profileId,
  });
  if (error) return { status: "error", message: messageForDbError(error) };
  refresh();
  if (data !== true) {
    return { status: "error", message: "Não foi possível convidar esta pessoa agora. Ela pode ter ficado indisponível." };
  }
  return { status: "success", message: "Convite enviado. Ele vale por 7 dias." };
}

async function simple(run: (supabase: Awaited<ReturnType<typeof createClient>>) => PromiseLike<{ error: { message?: string; code?: string } | null }>, success: string, role: "developer" | "client" = "developer"): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== role) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await run(supabase);
  if (error) return { status: "error", message: messageForDbError(error) };
  refresh();
  return { status: "success", message: success };
}

export async function acceptInvitationAction(invitationId: string): Promise<ActionState> {
  if (!uuidSchema.safeParse(invitationId).success) return NOT_ALLOWED;
  return simple(
    (s) => s.rpc("respond_team_invitation", { p_id: invitationId, p_accept: true }),
    "Você entrou na equipe.",
  );
}
export async function declineInvitationAction(invitationId: string): Promise<ActionState> {
  if (!uuidSchema.safeParse(invitationId).success) return NOT_ALLOWED;
  return simple(
    (s) => s.rpc("respond_team_invitation", { p_id: invitationId, p_accept: false }),
    "Convite recusado.",
  );
}
export async function cancelInvitationAction(invitationId: string): Promise<ActionState> {
  if (!uuidSchema.safeParse(invitationId).success) return NOT_ALLOWED;
  return simple((s) => s.rpc("cancel_team_invitation", { p_id: invitationId }), "Convite cancelado.");
}
export async function removeMemberAction(teamId: string, developerId: string): Promise<ActionState> {
  if (!uuidSchema.safeParse(teamId).success || !uuidSchema.safeParse(developerId).success) return NOT_ALLOWED;
  return simple(
    (s) => s.rpc("remove_team_member", { p_team_id: teamId, p_developer_id: developerId }),
    "Integrante removido.",
  );
}

export async function sendTeamProposalAction(
  projectId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "developer" || !uuidSchema.safeParse(projectId).success) return NOT_ALLOWED;

  const teamId = text(formData, "teamId");
  const raw = { message: text(formData, "message"), teamId };
  if (!uuidSchema.safeParse(teamId).success) {
    return { status: "error", message: "Escolha a equipe.", fieldErrors: { teamId: ["Escolha a equipe."] }, values: raw };
  }
  const parsed = proposalSchema.safeParse({ message: raw.message });
  if (!parsed.success) {
    return { status: "error", message: "Revise a mensagem.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_team_proposal", {
    p_project_id: projectId,
    p_team_id: teamId,
    p_message: parsed.data.message,
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };
  refresh();
  return { status: "success", message: "Proposta da equipe enviada. O contratante poderá ler a mensagem." };
}
