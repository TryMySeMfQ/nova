"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/features/identity/server/viewer";
import type { ActionState } from "@/features/identity/types";
import { uuidSchema } from "@/features/projects/schemas";
import { createClient } from "@/lib/supabase/server";

const FAILED: ActionState = { status: "error", message: "Não foi possível salvar agora. Tente novamente." };

/** Bookmarks (or removes) a public developer or team. Companies only; the database checks it again. */
export async function setFavoriteAction(kind: "developer" | "team", targetId: string, value: boolean): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "client") return { status: "error", message: "Só empresas podem favoritar." };
  if ((kind !== "developer" && kind !== "team") || !uuidSchema.safeParse(targetId).success) return FAILED;

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_favorite", { p_kind: kind, p_target: targetId, p_value: value });
  if (error) {
    if (error.message.includes("too_many_favorites")) return { status: "error", message: "Você chegou ao limite de 200 favoritos. Remova algum para adicionar outro." };
    if (error.message.includes("target_not_found")) return { status: "error", message: "Este perfil não está mais público." };
    return FAILED;
  }
  revalidatePath("/favoritos");
  revalidatePath("/desenvolvedores");
  revalidatePath("/equipes/explorar");
  return { status: "success", message: value ? "Adicionado aos favoritos." : "Removido dos favoritos." };
}
