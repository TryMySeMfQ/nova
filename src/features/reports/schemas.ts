import { z } from "zod";

export const REPORT_TARGETS = ["profile", "project", "proposal", "comment", "message", "review"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const REPORT_REASONS = ["spam", "abuse", "fraud", "inappropriate", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  spam: "Spam ou propaganda",
  abuse: "Ofensa ou assédio",
  fraud: "Golpe ou fraude",
  inappropriate: "Conteúdo impróprio",
  other: "Outro motivo",
};

export const REPORT_TARGET_LABEL: Record<ReportTarget, string> = {
  profile: "Perfil",
  project: "Projeto",
  proposal: "Proposta",
  comment: "Comentário",
  message: "Mensagem",
  review: "Avaliação",
};

export const REPORT_STATUS_LABEL = {
  open: "Pendente",
  resolved: "Resolvida",
  dismissed: "Arquivada",
} as const;

/**
 * Intermediate statuses of an OPEN report (issue #16, D-111). Informational: they never close the report and
 * do not replace the D-51 decision. `null` means "not triaged yet" and is shown as "Pendente".
 */
export const REPORT_TRIAGES = ["in_review", "awaiting_info", "forwarded"] as const;
export type ReportTriage = (typeof REPORT_TRIAGES)[number];

export const REPORT_TRIAGE_LABEL: Record<ReportTriage, string> = {
  in_review: "Em análise",
  awaiting_info: "Aguardando informações",
  forwarded: "Encaminhada",
};

/** The value the staff form sends: one of the three, or `null` to go back to "Pendente". */
export const triageSchema = z.enum(REPORT_TRIAGES).nullable();

/**
 * Reasons that make an open report urgent (D-111). Derived from the reason, never stored and never set by hand,
 * so it cannot drift: today only "Golpe ou fraude".
 */
export const URGENT_REASONS: readonly ReportReason[] = ["fraud"];

type ReportLike = { status: "open" | "resolved" | "dismissed"; reason: ReportReason; triage?: ReportTriage | null };

/** An OPEN report whose reason is urgent. A decided report is never urgent. */
export function isUrgentReport(report: Pick<ReportLike, "status" | "reason">): boolean {
  return report.status === "open" && URGENT_REASONS.includes(report.reason);
}

/** What the staff sees as the status: the triage while it is open and triaged, otherwise the D-51 status. */
export function reportStatusLabel(report: Pick<ReportLike, "status" | "triage">): string {
  if (report.status === "open" && report.triage) return REPORT_TRIAGE_LABEL[report.triage];
  return REPORT_STATUS_LABEL[report.status];
}

/** Queue order: urgent first, then the oldest first (the order the queue already had). */
export function compareForQueue(
  a: Pick<ReportLike, "status" | "reason"> & { created_at: string },
  b: Pick<ReportLike, "status" | "reason"> & { created_at: string },
): number {
  const urgency = Number(isUrgentReport(b)) - Number(isUrgentReport(a));
  return urgency !== 0 ? urgency : a.created_at.localeCompare(b.created_at);
}

export const reportSchema = z.object({
  reason: z.enum(REPORT_REASONS, { error: "Escolha o motivo." }),
  details: z
    .string()
    .trim()
    .max(1000, "Os detalhes devem ter no máximo 1000 caracteres.")
    .transform((value) => (value === "" ? null : value)),
});

export const RESOLVE_ACTIONS = ["dismiss", "resolve", "hide_comment", "takedown_project", "hide_review"] as const;
export type ResolveAction = (typeof RESOLVE_ACTIONS)[number];

export const RESOLVE_ACTION_LABEL: Record<ResolveAction, string> = {
  dismiss: "Arquivar (sem ação)",
  resolve: "Resolver (sem alterar conteúdo)",
  hide_comment: "Ocultar o comentário",
  takedown_project: "Retirar o projeto do ar",
  hide_review: "Ocultar a avaliação",
};

export const resolveSchema = z.object({
  action: z.enum(RESOLVE_ACTIONS, { error: "Escolha a ação." }),
  note: z
    .string()
    .trim()
    .min(10, "Explique a decisão com pelo menos 10 caracteres.")
    .max(1000, "A nota deve ter no máximo 1000 caracteres."),
});

/** Which staff actions fit which kind of target. */
export function actionsFor(target: ReportTarget): ResolveAction[] {
  if (target === "comment") return ["dismiss", "resolve", "hide_comment"];
  if (target === "review") return ["dismiss", "resolve", "hide_review"];
  if (target === "project") return ["dismiss", "resolve", "takedown_project"];
  return ["dismiss", "resolve"];
}
