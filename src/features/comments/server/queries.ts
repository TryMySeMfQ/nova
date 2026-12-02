import "server-only";
import { createClient } from "@/lib/supabase/server";

export type CommentRow = {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
  author: { display_name: string } | null;
};

/** Visible comments of a project (hidden and deleted ones are filtered by RLS). */
export async function listComments(projectId: string): Promise<CommentRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("project_comments")
    .select("id, author_id, body, created_at, author:profiles!author_id(display_name)")
    .eq("project_id", projectId)
    .is("hidden_at", null)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(200);
  return (data ?? []) as unknown as CommentRow[];
}
