import "server-only";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/features/projects/schemas";
import type { ProposalStatus } from "@/features/projects/status";

type Person = { id: string; display_name: string } | null;

export type ConversationRow = {
  id: string;
  client_id: string;
  developer_id: string;
  created_at: string;
  client: Person;
  developer: Person;
  proposal: { status: ProposalStatus; project: { id: string; title: string } | null } | null;
};

const COLUMNS =
  "id, client_id, developer_id, created_at, client:profiles!client_id(id, display_name), developer:profiles!developer_id(id, display_name), proposal:proposals!proposal_id(status, project:projects!project_id(id, title))";

export async function listMyConversations(): Promise<ConversationRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("conversations").select(COLUMNS).order("created_at", { ascending: false });
  return (data ?? []) as unknown as ConversationRow[];
}

export async function getConversation(id: string) {
  if (!uuidSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data: conversation } = await supabase.from("conversations").select(COLUMNS).eq("id", id).maybeSingle();
  if (!conversation) return null;
  const { data: messages } = await supabase
    .from("messages")
    .select("id, sender_id, body, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true })
    .limit(300);
  return {
    conversation: conversation as unknown as ConversationRow,
    messages: (messages ?? []) as { id: string; sender_id: string; body: string; created_at: string }[],
  };
}

/** proposal id -> conversation id, for the proposals the caller can see. */
export async function conversationIdsByProposal(proposalIds: string[]): Promise<Map<string, string>> {
  if (proposalIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.from("conversations").select("id, proposal_id").in("proposal_id", proposalIds);
  return new Map((data ?? []).map((row) => [row.proposal_id as string, row.id as string]));
}

export type LastMessage = { conversation_id: string; sender_id: string; body: string; created_at: string };

/** The latest message of each conversation, for the list. One query, newest first, first one per conversation wins. */
export async function lastMessagesByConversation(conversationIds: string[]): Promise<Map<string, LastMessage>> {
  if (conversationIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase
    .from("messages")
    .select("conversation_id, sender_id, body, created_at")
    .in("conversation_id", conversationIds)
    .order("created_at", { ascending: false })
    .limit(Math.max(200, conversationIds.length * 5));
  const latest = new Map<string, LastMessage>();
  for (const message of (data ?? []) as LastMessage[]) {
    if (!latest.has(message.conversation_id)) latest.set(message.conversation_id, message);
  }
  return latest;
}
