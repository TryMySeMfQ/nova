"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { bodySchema } from "@/features/comments/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { uuidSchema } from "@/features/projects/schemas";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

/** Opens (or reuses) the conversation around a proposal, then goes to it. */
export async function startConversationAction(proposalId: string): Promise<void> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(proposalId).success) redirect("/conversas");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_conversation", { p_proposal_id: proposalId });
  if (error || !data) redirect("/conversas?erro=1");
  revalidatePath("/", "layout");
  redirect(`/conversas/${data}`);
}

export async function sendMessageAction(
  conversationId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(conversationId).success) return NOT_ALLOWED;

  const value = formData.get("body");
  const raw = { body: typeof value === "string" ? value : "" };
  const parsed = bodySchema(2000).safeParse(raw.body);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revise a mensagem.",
      fieldErrors: { body: [parsed.error.issues[0]?.message ?? "Texto inválido."] },
      values: raw,
    };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_message", { p_conversation_id: conversationId, p_body: parsed.data });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };
  revalidatePath("/", "layout");
  return { status: "success", message: "Mensagem enviada." };
}
