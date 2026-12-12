"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom } from "@/features/identity/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { uuidSchema } from "@/features/projects/schemas";
import { appealMeasureSchema, applyMeasureSchema } from "./schemas";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function applyMeasureAction(
  targetUserId: string,
  reportId: string | null,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  // Real enforcement is in the database (staff role, 2FA); this only saves a round trip.
  if (!viewer || !viewer.staffRole || viewer.aal !== "aal2" || !uuidSchema.safeParse(targetUserId).success) {
    return NOT_ALLOWED;
  }
  const raw = {
    measure: text(formData, "measure"),
    justification: text(formData, "justification"),
    evidence: text(formData, "evidence"),
    expiresAt: text(formData, "expiresAt"),
  };
  const parsed = applyMeasureSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("apply_staff_measure", {
    p_target: targetUserId,
    p_measure: parsed.data.measure,
    p_justification: parsed.data.justification,
    p_evidence: parsed.data.evidence ?? "",
    p_report: reportId,
    p_expires_at: parsed.data.expiresAt,
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };
  revalidatePath("/", "layout");
  return { status: "success", message: "Medida aplicada e registrada na auditoria." };
}

export async function appealMeasureAction(measureId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(measureId).success) return NOT_ALLOWED;
  const raw = { text: text(formData, "text") };
  const parsed = appealMeasureSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("appeal_staff_measure", { p_id: measureId, p_text: parsed.data.text });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };
  revalidatePath("/conta/medidas");
  return { status: "success", message: "Contestação enviada. A moderação vai ler." };
}
