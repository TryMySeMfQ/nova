"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { uuidSchema } from "@/features/projects/schemas";
import { bodySchema } from "./schemas";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

export async function postCommentAction(projectId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(projectId).success) return NOT_ALLOWED;

  const value = formData.get("body");
  const raw = { body: typeof value === "string" ? value : "" };
  const parsed = bodySchema(1000).safeParse(raw.body);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revise o comentário.",
      fieldErrors: { body: [parsed.error.issues[0]?.message ?? "Texto inválido."] },
      values: raw,
    };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("post_comment", { p_project_id: projectId, p_body: parsed.data });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };
  revalidatePath("/", "layout");
  return { status: "success", message: "Comentário publicado." };
}

export async function deleteCommentAction(commentId: string): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(commentId).success) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_comment", { p_id: commentId });
  if (error) return { status: "error", message: messageForDbError(error) };
  revalidatePath("/", "layout");
  return { status: "success", message: "Comentário apagado." };
}
