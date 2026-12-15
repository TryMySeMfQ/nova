import "server-only";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/features/projects/schemas";
import type { TaskStatus } from "../schemas";

export type TaskRow = {
  id: string;
  contract_id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  assigned_to: string | null;
  due_date: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  assignee: { id: string; display_name: string } | null;
};

const COLUMNS =
  "id, contract_id, title, description, status, assigned_to, due_date, created_by, created_at, updated_at, assignee:profiles!assigned_to(id, display_name)";

/** Tasks of a contract. RLS limits this to the client and the contract participants. */
export async function listContractTasks(contractId: string): Promise<TaskRow[]> {
  if (!uuidSchema.safeParse(contractId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("tasks")
    .select(COLUMNS)
    .eq("contract_id", contractId)
    .order("created_at", { ascending: true });
  return (data ?? []) as unknown as TaskRow[];
}
