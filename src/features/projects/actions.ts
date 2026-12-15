"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom } from "@/features/identity/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { projectSkillsSchema } from "@/features/skills/schemas";
import { messageForDbError } from "./errors";
import { projectSchema, proposalSchema, uuidSchema } from "./schemas";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function projectFields(formData: FormData) {
  return {
    title: text(formData, "title"),
    description: text(formData, "description"),
    min: text(formData, "min"),
    max: text(formData, "max"),
    paymentNote: text(formData, "paymentNote"),
    slots: text(formData, "slots"),
    modality: text(formData, "modality"),
    deadline: text(formData, "deadline"),
    difficulty: text(formData, "difficulty"),
  };
}

function refresh() {
  revalidatePath("/", "layout");
}

/* ------------------------------ Contractor ------------------------------ */

export async function createProjectAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "client") return NOT_ALLOWED;

  const raw = projectFields(formData);
  const parsed = projectSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos destacados.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_project", {
    p_title: parsed.data.title,
    p_description: parsed.data.description,
    p_min_cents: parsed.data.min,
    p_max_cents: parsed.data.max,
    p_payment_note: parsed.data.paymentNote,
    p_slots: parsed.data.slots,
    p_deadline: parsed.data.deadline,
    p_difficulty: parsed.data.difficulty,
  });
  if (error || !data) return { status: "error", message: messageForDbError(error), values: raw };
  if (parsed.data.modality === "team") {
    const modality = await supabase.rpc("set_project_modality", { p_id: data, p_modality: "team" });
    if (modality.error) return { status: "error", message: messageForDbError(modality.error), values: raw };
  }

  refresh();
  redirect(`/meus-projetos/${data}`);
}

export async function updateProjectAction(
  projectId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "client" || !uuidSchema.safeParse(projectId).success) return NOT_ALLOWED;

  const raw = projectFields(formData);
  const parsed = projectSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos destacados.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_project", {
    p_id: projectId,
    p_title: parsed.data.title,
    p_description: parsed.data.description,
    p_min_cents: parsed.data.min,
    p_max_cents: parsed.data.max,
    p_payment_note: parsed.data.paymentNote,
    p_slots: parsed.data.slots,
    p_deadline: parsed.data.deadline,
    p_difficulty: parsed.data.difficulty,
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };
  if (parsed.data.modality) {
    const modality = await supabase.rpc("set_project_modality", { p_id: projectId, p_modality: parsed.data.modality });
    if (modality.error) return { status: "error", message: messageForDbError(modality.error), values: raw };
  }

  refresh();
  redirect(`/meus-projetos/${projectId}`);
}

async function ownerTransition(
  projectId: string,
  rpc: "submit_project" | "close_project" | "cancel_project",
  success: string,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "client" || !uuidSchema.safeParse(projectId).success) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc(rpc, { p_id: projectId });
  if (error) return { status: "error", message: messageForDbError(error) };
  refresh();
  return { status: "success", message: success };
}

export async function submitProjectAction(projectId: string): Promise<ActionState> {
  return ownerTransition(projectId, "submit_project", "Projeto enviado para revisão.");
}
export async function closeProjectAction(projectId: string): Promise<ActionState> {
  return ownerTransition(projectId, "close_project", "O projeto não recebe mais propostas.");
}
export async function cancelProjectAction(projectId: string): Promise<ActionState> {
  return ownerTransition(projectId, "cancel_project", "Projeto cancelado.");
}

/** Replaces the project's technology tags with exactly the chosen set (D-108). Owner only. */
export async function setProjectSkillsAction(
  projectId: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "client" || !uuidSchema.safeParse(projectId).success) return NOT_ALLOWED;

  const skillIds = formData.getAll("skillIds").filter((v): v is string => typeof v === "string");
  const parsed = projectSkillsSchema.safeParse({ skillIds });
  if (!parsed.success) {
    return { status: "error", message: "Revise as tecnologias escolhidas.", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_project_skills", { p_project_id: projectId, p_skill_ids: parsed.data.skillIds });
  if (error) return { status: "error", message: messageForDbError(error) };

  revalidatePath(`/meus-projetos/${projectId}/editar`);
  revalidatePath("/projetos");
  return { status: "success", message: "Tecnologias salvas." };
}

/* ------------------------------- Developer ------------------------------ */

export async function sendProposalAction(
  projectId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "developer" || !uuidSchema.safeParse(projectId).success) return NOT_ALLOWED;

  const raw = { message: text(formData, "message") };
  const parsed = proposalSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise a mensagem.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("send_proposal", {
    p_project_id: projectId,
    p_message: parsed.data.message,
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };

  refresh();
  return { status: "success", message: "Proposta enviada. O contratante poderá ler a sua mensagem." };
}

export async function withdrawProposalAction(proposalId: string): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "developer" || !uuidSchema.safeParse(proposalId).success) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_proposal", { p_id: proposalId });
  if (error) return { status: "error", message: messageForDbError(error) };
  refresh();
  return { status: "success", message: "Proposta retirada." };
}
