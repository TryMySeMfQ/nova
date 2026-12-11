"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { uuidSchema } from "@/features/projects/schemas";
import { createClient } from "@/lib/supabase/server";
import { IMAGE_PURPOSES, inspectImage, type ImagePurpose } from "./rules";
import { imageUploadLimiter } from "./server/limits";

const FAILED: ActionState = { status: "error", message: "Não foi possível salvar a imagem agora. Tente novamente." };
const FORBIDDEN: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

const parseTarget = (purpose: string, teamId: string | null) =>
  (IMAGE_PURPOSES as readonly string[]).includes(purpose) && (teamId === null || uuidSchema.safeParse(teamId).success);

function refresh(teamId: string | null, viewerId: string) {
  revalidatePath("/perfil");
  revalidatePath(teamId ? `/equipes/${teamId}` : `/desenvolvedores/${viewerId}`);
  revalidatePath(`/empresas/${viewerId}`);
}

/**
 * Uploads one image for the signed-in person (or the team, for its leader). The file is checked by its
 * content here, stored under the owner's prefix with the owner's own session (storage policy), and
 * registered as `pending`: it is public only after a moderator approves it (D-96).
 */
export async function uploadImageAction(purpose: ImagePurpose, teamId: string | null, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return FORBIDDEN;
  if (!parseTarget(purpose, teamId)) return FAILED;

  const file = formData.get("file");
  if (!(file instanceof File)) return { status: "error", message: "Escolha um arquivo." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspected = inspectImage(bytes, purpose);
  if (!inspected.ok) return { status: "error", message: inspected.message };

  const limit = await imageUploadLimiter.check(viewer.id);
  if (!limit.allowed) return { status: "error", message: "Você enviou várias imagens seguidas. Aguarde alguns minutos e tente de novo." };

  const supabase = await createClient();
  const path = `${teamId ? `t/${teamId}` : `p/${viewer.id}`}/${purpose}-${randomUUID()}.${inspected.extension}`;
  const upload = await supabase.storage.from("images").upload(path, bytes, { contentType: inspected.mime, upsert: false });
  if (upload.error) return FAILED;

  const { data: oldPath, error } = await supabase.rpc("register_profile_image", {
    p_team: teamId,
    p_purpose: purpose,
    p_path: path,
    p_mime: inspected.mime,
    p_size: bytes.length,
  });
  if (error) {
    await supabase.storage.from("images").remove([path]);
    return error.message.includes("forbidden") ? FORBIDDEN : FAILED;
  }

  if (typeof oldPath === "string") await supabase.storage.from("images").remove([oldPath]);
  refresh(teamId, viewer.id);
  return { status: "success", message: "Imagem enviada. Ela aparece no perfil público depois que a moderação aprovar." };
}

/** Removes the current image of a purpose and deletes its file. */
export async function removeImageAction(purpose: ImagePurpose, teamId: string | null): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return FORBIDDEN;
  if (!parseTarget(purpose, teamId)) return FAILED;

  const supabase = await createClient();
  const { data: oldPath, error } = await supabase.rpc("remove_profile_image", { p_team: teamId, p_purpose: purpose });
  if (error) return error.message.includes("forbidden") ? FORBIDDEN : FAILED;
  if (typeof oldPath === "string") await supabase.storage.from("images").remove([oldPath]);
  refresh(teamId, viewer.id);
  return { status: "success", message: "Imagem removida." };
}

/** Moderator decision on a pending image. The database requires staff with 2FA and a reason to reject. */
export async function reviewImageAction(id: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  if (!uuidSchema.safeParse(id).success) return FAILED;
  const decision = formData.get("decision");
  if (decision !== "approve" && decision !== "reject") return FAILED;
  const approve = decision === "approve";
  const raw = formData.get("reason");
  const reason = typeof raw === "string" ? raw.trim() : "";
  if (!approve && (reason.length < 3 || reason.length > 300)) {
    return { status: "error", message: "Explique o motivo em 3 a 300 caracteres." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_profile_image", { p_id: id, p_approve: approve, p_reason: approve ? null : reason });
  if (error) {
    if (error.message.includes("forbidden")) return FORBIDDEN;
    if (error.message.includes("invalid_state")) return { status: "error", message: "Esta imagem já foi revisada." };
    if (error.message.includes("cannot_review_own_image")) return { status: "error", message: "Você não pode revisar a sua própria imagem." };
    return FAILED;
  }
  revalidatePath("/moderacao/imagens");
  return { status: "success", message: approve ? "Imagem aprovada." : "Imagem rejeitada." };
}
