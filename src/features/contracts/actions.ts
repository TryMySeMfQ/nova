"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom } from "@/features/identity/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { uuidSchema } from "@/features/projects/schemas";
import { cancelContractSchema } from "./schemas";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

function refresh() {
  revalidatePath("/", "layout");
}

/* --------------------- Contractor: review proposals --------------------- */

type OwnerRpc = "shortlist_proposal" | "reject_proposal" | "accept_proposal";

async function ownerProposalAction(proposalId: string, rpc: OwnerRpc, success: string): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "client" || !uuidSchema.safeParse(proposalId).success) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc(rpc, { p_id: proposalId });
  if (error) return { status: "error", message: messageForDbError(error) };
  refresh();
  return { status: "success", message: success };
}

export async function shortlistProposalAction(proposalId: string): Promise<ActionState> {
  return ownerProposalAction(proposalId, "shortlist_proposal", "Proposta pré-selecionada.");
}
export async function rejectProposalAction(proposalId: string): Promise<ActionState> {
  return ownerProposalAction(proposalId, "reject_proposal", "Proposta não selecionada.");
}
export async function acceptProposalAction(proposalId: string): Promise<ActionState> {
  return ownerProposalAction(proposalId, "accept_proposal", "Proposta aceita. A contratação foi registrada.");
}

/* ----------------------- Both parties: the contract ---------------------- */

export async function confirmCompletionAction(contractId: string): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(contractId).success) return NOT_ALLOWED;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("confirm_completion", { p_contract_id: contractId });
  if (error) return { status: "error", message: messageForDbError(error) };
  refresh();
  return {
    status: "success",
    message:
      data === "completed"
        ? "As duas partes confirmaram. A contratação está concluída."
        : "Sua confirmação foi registrada. Falta a confirmação da outra parte.",
  };
}

export async function cancelContractAction(
  contractId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(contractId).success) return NOT_ALLOWED;

  const value = formData.get("reason");
  const raw = { reason: typeof value === "string" ? value : "" };
  const parsed = cancelContractSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise o motivo.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_contract", {
    p_contract_id: contractId,
    p_reason: parsed.data.reason,
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };

  refresh();
  return { status: "success", message: "Contratação cancelada." };
}
