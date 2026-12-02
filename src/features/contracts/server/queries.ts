import "server-only";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/features/projects/schemas";
import type { ContractStatus } from "../status";

export type TermsSnapshot = {
  project_title: string;
  project_description: string;
  remuneration_min_cents: number;
  remuneration_max_cents: number;
  payment_note: string | null;
  proposal_message: string;
  team_name?: string | null;
  accepted_at: string;
};

export type ContractRow = {
  id: string;
  project_id: string;
  client_id: string;
  status: ContractStatus;
  terms_snapshot: TermsSnapshot;
  client_confirmed_at: string | null;
  developer_confirmed_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string;
  client: { display_name: string } | null;
  participants: { developer: { id: string; display_name: string } | null }[];
};

const COLUMNS =
  "id, project_id, client_id, status, terms_snapshot, client_confirmed_at, developer_confirmed_at, completed_at, cancelled_at, cancel_reason, created_at, client:profiles!client_id(display_name), participants:contract_participants(developer:profiles!developer_id(id, display_name))";

/** Contracts the caller takes part in. RLS limits the rows to the two parties. */
export async function listMyContracts(): Promise<ContractRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("contracts").select(COLUMNS).order("created_at", { ascending: false });
  return (data ?? []) as unknown as ContractRow[];
}

export async function getContract(id: string): Promise<ContractRow | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("contracts").select(COLUMNS).eq("id", id).maybeSingle();
  return (data as unknown as ContractRow | null) ?? null;
}

/** proposal id -> contract id, for the proposals the caller can see. */
export async function contractIdsByProposal(proposalIds: string[]): Promise<Map<string, string>> {
  if (proposalIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.from("contracts").select("id, proposal_id").in("proposal_id", proposalIds);
  return new Map((data ?? []).map((row) => [row.proposal_id as string, row.id as string]));
}
