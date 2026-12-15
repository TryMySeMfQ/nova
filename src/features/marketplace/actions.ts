"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { uuidSchema } from "@/features/projects/schemas";
import { createClient } from "@/lib/supabase/server";

const FAILED: ActionState = { status: "error", message: "Não foi possível salvar agora. Tente novamente." };

/**
 * Bookmarks (or removes) a public developer/team (companies) or a published project
 * (developers, D-108). The database checks the role and the target again.
 */
export async function setFavoriteAction(kind: "developer" | "team" | "project", targetId: string, value: boolean): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  if ((kind !== "developer" && kind !== "team" && kind !== "project") || !uuidSchema.safeParse(targetId).success) return FAILED;
  if (kind === "project" ? viewer.role !== "developer" : viewer.role !== "client") {
    return { status: "error", message: kind === "project" ? "Só desenvolvedores podem favoritar projetos." : "Só empresas podem favoritar." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_favorite", { p_kind: kind, p_target: targetId, p_value: value });
  if (error) {
    if (error.message.includes("too_many_favorites")) return { status: "error", message: "Você chegou ao limite de 200 favoritos. Remova algum para adicionar outro." };
    if (error.message.includes("target_not_found")) return { status: "error", message: kind === "project" ? "Este projeto não está mais publicado." : "Este perfil não está mais público." };
    if (error.message.includes("forbidden")) return { status: "error", message: "Você não tem permissão para esta ação." };
    return FAILED;
  }
  revalidatePath("/favoritos");
  revalidatePath("/desenvolvedores");
  revalidatePath("/equipes/explorar");
  revalidatePath("/projetos");
  return { status: "success", message: value ? "Adicionado aos favoritos." : "Removido dos favoritos." };
}

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
};

/** A company invites a public developer or team to one of its published projects. Not a contract, not a proposal. */
export async function inviteToProjectAction(kind: "developer" | "team", targetId: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "client") return { status: "error", message: "Só empresas podem convidar." };
  const projectId = text(formData, "projectId");
  const message = text(formData, "message");
  if ((kind !== "developer" && kind !== "team") || !uuidSchema.safeParse(targetId).success) return FAILED;
  if (!uuidSchema.safeParse(projectId).success) return { status: "error", message: "Escolha um projeto.", values: { message } };
  if (message !== "" && (message.length < 2 || message.length > 500)) {
    return { status: "error", message: "A mensagem deve ter de 2 a 500 caracteres.", values: { projectId, message } };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("invite_to_project", { p_project: projectId, p_kind: kind, p_target: targetId, p_message: message === "" ? null : message });
  if (error) return { status: "error", message: messageForDbError(error), values: { projectId, message } };
  revalidatePath(`/meus-projetos/${projectId}`);
  return { status: "success", message: "Convite enviado. Quem recebe decide se envia uma proposta." };
}

/** The invited developer, or the leader of the invited team, answers. Answering changes nothing else. */
export async function respondToProjectInvitationAction(id: string, accept: boolean): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "developer" || !uuidSchema.safeParse(id).success) return { status: "error", message: "Você não tem permissão para esta ação." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_to_project_invitation", { p_id: id, p_accept: accept });
  if (error) return { status: "error", message: messageForDbError(error) };
  revalidatePath("/convites");
  return { status: "success", message: accept ? "Convite aceito. Agora você pode enviar uma proposta ao projeto." : "Convite recusado." };
}

export async function cancelProjectInvitationAction(id: string): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "client" || !uuidSchema.safeParse(id).success) return { status: "error", message: "Você não tem permissão para esta ação." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_project_invitation", { p_id: id });
  if (error) return { status: "error", message: messageForDbError(error) };
  revalidatePath("/meus-projetos", "layout");
  return { status: "success", message: "Convite cancelado." };
}
