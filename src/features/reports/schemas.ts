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
