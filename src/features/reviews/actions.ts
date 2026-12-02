"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom } from "@/features/identity/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { uuidSchema } from "@/features/projects/schemas";
import { reviewSchema } from "./schemas";

const NOT_ALLOWED: ActionState = { status: "error", message: "Você não tem permissão para esta ação." };

export async function submitReviewAction(
  contractId: string,
  revieweeId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || !uuidSchema.safeParse(contractId).success || !uuidSchema.safeParse(revieweeId).success) {
    return NOT_ALLOWED;
  }
  const rating = formData.get("rating");
  const comment = formData.get("comment");
  const raw = {
    rating: typeof rating === "string" ? rating : "",
    comment: typeof comment === "string" ? comment : "",
  };
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revise os campos.", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_review", {
    p_contract: contractId,
    p_reviewee: revieweeId,
    p_rating: parsed.data.rating,
    // The function has no default for p_comment, so the argument must always be sent.
    p_comment: parsed.data.comment ?? "",
  });
  if (error) return { status: "error", message: messageForDbError(error), values: raw };
  revalidatePath("/", "layout");
  return {
    status: "success",
    message: "Avaliação enviada. Ela aparece para a outra pessoa quando ela também avaliar ou ao fim do prazo.",
  };
}
