import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { DraftWriter } from "../save-draft";

/**
 * Creates the draft through the same database functions the project form uses
 * (`create_project`, `set_project_modality`), with the signed-in user's session. RLS and the
 * `client` role check therefore apply; the service-role key is never involved. The project is
 * created as a DRAFT: publishing stays in the normal flow (review by the moderation).
 */
export function createDraftWriter(userId: string): DraftWriter {
  return {
    async hasRecentDuplicate(title, sinceMs) {
      const supabase = await createClient();
      const since = new Date(Date.now() - sinceMs).toISOString();
      const { data, error } = await supabase
        .from("projects")
        .select("id")
        .eq("owner_id", userId)
        .eq("status", "draft")
        .eq("title", title)
        .gte("created_at", since)
        .limit(1);
      if (error) throw new Error("duplicate_check_failed");
      return (data ?? []).length > 0;
    },

    async createDraft({ title, description, minCents, maxCents, slots, modality }) {
      const supabase = await createClient();
      const { data, error } = await supabase.rpc("create_project", {
        p_title: title,
        p_description: description,
        p_min_cents: minCents,
        p_max_cents: maxCents,
        p_payment_note: null,
        p_slots: slots,
      });
      if (error || !data) throw new Error("create_failed");
      if (modality === "team") {
        const set = await supabase.rpc("set_project_modality", { p_id: data, p_modality: "team" });
        if (set.error) throw new Error("modality_failed");
      }
      return { id: data as string };
    },
  };
}
