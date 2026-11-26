export type ProjectStatus = "draft" | "in_review" | "published" | "rejected" | "closed" | "cancelled";
export type ProposalStatus = "pending" | "withdrawn";

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  draft: "Rascunho",
  in_review: "Em revisão",
  published: "Publicado",
  rejected: "Rejeitado",
  closed: "Fechado para propostas",
  cancelled: "Cancelado",
};

export const PROPOSAL_STATUS_LABEL: Record<ProposalStatus, string> = {
  pending: "Enviada",
  withdrawn: "Retirada",
};

/** Statuses in which the owner may edit the content. */
export const EDITABLE: ProjectStatus[] = ["draft", "rejected", "published"];
export const SUBMITTABLE: ProjectStatus[] = ["draft", "rejected"];
