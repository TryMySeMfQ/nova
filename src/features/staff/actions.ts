"use server";

import { revalidatePath } from "next/cache";
import { fieldErrorsFrom } from "@/features/identity/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { grantStaffSchema, reviewSchema, uuidSchema } from "@/features/projects/schemas";
import { createClient } from "@/lib/supabase/server";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** UX guard only: the database re-checks staff role and the 2FA session. */
async function staffViewer(roles: ("moderator" | "administrator")[]) {
  const viewer = await getViewer();
  if (!viewer || !viewer.staffRole || !roles.includes(viewer.staffRole) || viewer.aal !== "aal2") return null;
  return viewer;
}

export async function reviewProjectAction(
  projectId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await staffViewer(["moderator", "administrator"])) || !uuidSchema.safeParse(projectId).success) {
    return NOT_ALLOWED;
  }

  const raw = { decision: text(formData, "decision"), note: text(formData, "note") };
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise a decisão.", fieldErrors: fieldErrorsFrom(parsed.error), values: { note: raw.note } };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_project", {
    p_id: projectId,
    p_approve: parsed.data.decision === "approve",
    p_note: parsed.data.note || null,
  });
  if (error) return { status: "error", message: messageForDbError(error), values: { note: raw.note } };

  revalidatePath("/", "layout");
  return {
    status: "success",
    message: parsed.data.decision === "approve" ? "Projeto aprovado e publicado." : "Projeto rejeitado. O contratante verá o motivo.",
  };
}

export async function grantStaffAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await staffViewer(["administrator"]))) return NOT_ALLOWED;

  const raw = { email: text(formData, "email"), role: text(formData, "role") };
  const parsed = grantStaffSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos.", fieldErrors: fieldErrorsFrom(parsed.error), values: { email: raw.email } };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("grant_staff_role", { p_email: parsed.data.email, p_role: parsed.data.role });
  if (error) {
    const message = error.message.includes("user_not_found")
      ? "Não existe conta com esse e-mail. A pessoa precisa criar uma conta antes."
      : messageForDbError(error);
    return { status: "error", message, values: { email: raw.email } };
  }

  revalidatePath("/", "layout");
  return { status: "success", message: "Acesso concedido. A pessoa precisa ativar o 2FA no primeiro acesso." };
}

export async function revokeStaffAction(userId: string): Promise<ActionState> {
  if (!(await staffViewer(["administrator"])) || !uuidSchema.safeParse(userId).success) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_staff_role", { p_user: userId });
  if (error) return { status: "error", message: messageForDbError(error) };
  revalidatePath("/", "layout");
  return { status: "success", message: "Acesso removido." };
}
