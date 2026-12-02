export type ProjectStatus =
  | "draft"
  | "in_review"
  | "published"
  | "rejected"
  | "closed"
  | "cancelled"
  | "in_progress"
  | "completed";
export type ProposalStatus = "pending" | "shortlisted" | "accepted" | "rejected" | "withdrawn";

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  draft: "Rascunho",
  in_review: "Em revisão",
  published: "Publicado",
  rejected: "Rejeitado",
  closed: "Fechado para propostas",
  cancelled: "Cancelado",
  in_progress: "Em andamento",
  completed: "Concluído",
};

export const PROPOSAL_STATUS_LABEL: Record<ProposalStatus, string> = {
  pending: "Enviada",
  shortlisted: "Pré-selecionada",
  accepted: "Aceita",
  rejected: "Não selecionada",
  withdrawn: "Retirada",
};

/** Statuses in which the owner may edit the content. */
export const EDITABLE: ProjectStatus[] = ["draft", "rejected", "published"];
export const SUBMITTABLE: ProjectStatus[] = ["draft", "rejected"];

/** Proposal statuses that still count as an active proposal (D-43). */
export const ACTIVE_PROPOSAL: ProposalStatus[] = ["pending", "shortlisted", "accepted"];
/** Proposal statuses the owner can still act on. */
export const REVIEWABLE_PROPOSAL: ProposalStatus[] = ["pending", "shortlisted"];
