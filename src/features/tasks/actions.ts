"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom } from "@/features/identity/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { uuidSchema } from "@/features/projects/schemas";
import { TASK_STATUSES, taskFormSchema, type TaskStatus } from "./schemas";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function refresh(contractId: string) {
  revalidatePath(`/contratacoes/${contractId}`);
  revalidatePath(`/contratacoes/${contractId}/tarefas`);
}

function parseTaskForm(formData: FormData) {
  const raw = {
    title: text(formData, "title"),
    description: text(formData, "description"),
    assignedTo: text(formData, "assignedTo"),
    dueDate: text(formData, "dueDate"),
  };
  return { raw, parsed: taskFormSchema.safeParse(raw) };
}

export async function createTaskAction(contractId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(contractId).success) return NOT_ALLOWED;

  const { raw, parsed } = parseTaskForm(formData);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_task", {
    p_contract_id: contractId,
    p_title: parsed.data.title,
    p_description: parsed.data.description,
    p_assigned_to: parsed.data.assignedTo,
    p_due_date: parsed.data.dueDate,
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };

  refresh(contractId);
  return { status: "success", message: "Tarefa criada." };
}

export async function updateTaskAction(
  contractId: string,
  taskId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(taskId).success) return NOT_ALLOWED;

  const { raw, parsed } = parseTaskForm(formData);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_task", {
    p_task_id: taskId,
    p_title: parsed.data.title,
    p_description: parsed.data.description,
    p_assigned_to: parsed.data.assignedTo,
    p_due_date: parsed.data.dueDate,
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };

  refresh(contractId);
  return { status: "success", message: "Tarefa atualizada." };
}

export async function setTaskStatusAction(contractId: string, taskId: string, status: TaskStatus): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(taskId).success || !TASK_STATUSES.includes(status)) return NOT_ALLOWED;

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_task_status", { p_task_id: taskId, p_status: status });
  if (error) return { status: "error", message: messageForDbError(error) };

  refresh(contractId);
  return { status: "success", message: "Tarefa movida." };
}

export async function deleteTaskAction(contractId: string, taskId: string): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(taskId).success) return NOT_ALLOWED;

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_task", { p_task_id: taskId });
  if (error) return { status: "error", message: messageForDbError(error) };

  refresh(contractId);
  return { status: "success", message: "Tarefa excluída." };
}
