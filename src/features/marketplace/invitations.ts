import type { InvitationStatus } from "./server/queries";

export const INVITATION_STATUS_LABELS: Record<InvitationStatus, string> = {
  pending: "Aguardando resposta",
  accepted: "Aceito",
  declined: "Recusado",
  cancelled: "Cancelado",
};
