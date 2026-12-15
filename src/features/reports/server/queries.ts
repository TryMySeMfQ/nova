import "server-only";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/features/projects/schemas";
import { URGENT_REASONS, compareForQueue, type ReportReason, type ReportTarget, type ReportTriage } from "../schemas";

export type ReportRow = {
  id: string;
  target_type: ReportTarget;
  target_id: string;
  reason: ReportReason;
  details: string | null;
  status: "open" | "resolved" | "dismissed";
  triage: ReportTriage | null;
  created_at: string;
  reporter: { display_name: string } | null;
};

const COLUMNS =
  "id, target_type, target_id, reason, details, status, triage, created_at, reporter:profiles!reporter_id(display_name)";

/** Open reports: urgent first (D-111), then oldest first. Only staff with a 2FA session get rows (RLS). */
export async function listOpenReports(): Promise<ReportRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("reports")
    .select(COLUMNS)
    .eq("status", "open")
    .order("created_at", { ascending: true });
  return ((data ?? []) as unknown as ReportRow[]).sort(compareForQueue);
}

/** Latest reports regardless of status, for the dashboard preview. */
export async function listRecentReports(limit = 5): Promise<ReportRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("reports").select(COLUMNS).order("created_at", { ascending: false }).limit(limit);
  return (data ?? []) as unknown as ReportRow[];
}

export type ReportCounts = { open: number; resolved: number; dismissed: number };

/** Real counts for the moderation dashboard, by status. Same RLS as the queue: staff with a 2FA session. */
export async function countReportsByStatus(): Promise<ReportCounts> {
  const supabase = await createClient();
  const [open, resolved, dismissed] = await Promise.all([
    supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
    supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "resolved"),
    supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "dismissed"),
  ]);
  return { open: open.count ?? 0, resolved: resolved.count ?? 0, dismissed: dismissed.count ?? 0 };
}

export type OpenReportBreakdown = { urgent: number; inReview: number; awaitingInfo: number; forwarded: number };

/** Open reports by situation, for the moderation dashboard (D-111). Same RLS as the queue. */
export async function countOpenReportsBreakdown(): Promise<OpenReportBreakdown> {
  const supabase = await createClient();
  const open = () => supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "open");
  const [urgent, inReview, awaitingInfo, forwarded] = await Promise.all([
    open().in("reason", [...URGENT_REASONS]),
    open().eq("triage", "in_review"),
    open().eq("triage", "awaiting_info"),
    open().eq("triage", "forwarded"),
  ]);
  return {
    urgent: urgent.count ?? 0,
    inReview: inReview.count ?? 0,
    awaitingInfo: awaitingInfo.count ?? 0,
    forwarded: forwarded.count ?? 0,
  };
}

export async function getReport(id: string): Promise<ReportRow | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("reports").select(COLUMNS).eq("id", id).maybeSingle();
  return (data as unknown as ReportRow | null) ?? null;
}

export type ReportedMessage = { id: string; sender_id: string; body: string; created_at: string };

/**
 * Reads the conversation of a reported message. The database allows this only for staff
 * with a 2FA session, only while the report is open, and writes an audit entry each time.
 */
export async function readReportedConversation(reportId: string): Promise<ReportedMessage[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("staff_read_reported_conversation", { p_report_id: reportId });
  return (data ?? []) as ReportedMessage[];
}

/** The text of a reported comment, for the reviewer. */
export async function getReportedComment(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("project_comments")
    .select("id, body, project_id, created_at, author:profiles!author_id(display_name)")
    .eq("id", id)
    .maybeSingle();
  return (data as unknown as {
    id: string;
    body: string;
    project_id: string;
    created_at: string;
    author: { display_name: string } | null;
  } | null) ?? null;
}

/** The text of a reported review, for the reviewer (staff can read all reviews through RLS). */
export async function getReportedReview(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("reviews")
    .select("id, rating, comment, created_at, hidden_at")
    .eq("id", id)
    .maybeSingle();
  return (data as unknown as {
    id: string;
    rating: number;
    comment: string | null;
    created_at: string;
    hidden_at: string | null;
  } | null) ?? null;
}

export type AuditRow = {
  id: number;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

/** Latest audit entries. Only administrators with a 2FA session get rows (RLS). */
export async function listAudit(limit = 100): Promise<AuditRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("audit_log")
    .select("id, actor_id, action, target_type, target_id, details, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as AuditRow[];
}
