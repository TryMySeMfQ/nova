"use server";

import { revalidatePath } from "next/cache";
import { fieldErrorsFrom } from "@/features/identity/schemas";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { messageForDbError } from "@/features/projects/errors";
import { createClient } from "@/lib/supabase/server";
import { profileSkillsSchema } from "./schemas";

/**
 * Replaces the signed-in developer's tags with the chosen set. Identity comes from the
 * session; the form never says whose profile it is. The database function re-checks the
 * role, the catalog and the limit.
 */
export async function setProfileSkillsAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  if (viewer.role !== "developer") {
    return { status: "error", message: "Só contas de desenvolvedor têm habilidades." };
  }

  const skillIds = formData.getAll("skillIds").filter((v): v is string => typeof v === "string");
  const parsed = profileSkillsSchema.safeParse({ skillIds });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revise as habilidades escolhidas.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_profile_skills", { p_skill_ids: parsed.data.skillIds });
  if (error) return { status: "error", message: messageForDbError(error) };

  revalidatePath("/", "layout");
  return { status: "success", message: "Habilidades salvas." };
}
