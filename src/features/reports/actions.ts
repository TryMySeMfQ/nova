"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom } from "@/features/identity/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { uuidSchema } from "@/features/projects/schemas";
import { REPORT_TARGETS, reportSchema, resolveSchema, triageSchema } from "./schemas";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createReportAction(
  target: string,
  targetId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (
    !viewer ||
    !(REPORT_TARGETS as readonly string[]).includes(target) ||
    !uuidSchema.safeParse(targetId).success
  ) {
    return NOT_ALLOWED;
  }
  const raw = { reason: text(formData, "reason"), details: text(formData, "details") };
  const parsed = reportSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_report", {
    p_type: target as (typeof REPORT_TARGETS)[number],
    p_target_id: targetId,
    p_reason: parsed.data.reason,
    // The function has no default for p_details, so the argument must always be sent.
    p_details: parsed.data.details ?? "",
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };
  return { status: "success", message: "Denúncia enviada. A moderação vai analisar. Obrigado por avisar." };
}

export async function resolveReportAction(
  reportId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  // Real enforcement is in the database (2FA staff session); this only saves a round trip.
  if (!viewer || !viewer.staffRole || viewer.aal !== "aal2" || !uuidSchema.safeParse(reportId).success) {
    return NOT_ALLOWED;
  }
  const raw = { action: text(formData, "action"), note: text(formData, "note") };
  const parsed = resolveSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("resolve_report", {
    p_id: reportId,
    p_action: parsed.data.action,
    p_note: parsed.data.note,
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };
  revalidatePath("/", "layout");
  return { status: "success", message: "Denúncia encerrada e registrada na auditoria." };
}

/**
 * Sets the intermediate status of an OPEN report (issue #16, D-111), or `null` to go back to "Pendente". It is
 * informational: it never closes the report. The database re-checks the 2FA staff session and audits the change.
 */
export async function setReportTriageAction(reportId: string, triage: string | null): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !viewer.staffRole || viewer.aal !== "aal2" || !uuidSchema.safeParse(reportId).success) {
    return NOT_ALLOWED;
  }
  const parsed = triageSchema.safeParse(triage);
  if (!parsed.success) return { status: "error", message: "Escolha uma situação válida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_report_triage", { p_id: reportId, p_triage: parsed.data });
  if (error) return { status: "error", message: messageForDbError(error) };
  revalidatePath("/", "layout");
  return { status: "success", message: "Situação da denúncia atualizada." };
}
