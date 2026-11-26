const GENERIC = "Não foi possível concluir agora. Tente novamente em instantes.";

/**
 * Turns an error raised by one of the database functions into a message safe
 * to show. The raw message is never shown to the user.
 */
export function messageForDbError(error: { message?: string; code?: string } | null): string {
  const text = error?.message ?? "";
  if (text.includes("forbidden") || error?.code === "42501") {
    return "Você não tem permissão para esta ação.";
  }
  if (text.includes("project_not_found") || text.includes("proposal_not_found") || text.includes("user_not_found")) {
    return "Não encontramos o item solicitado.";
  }
  if (text.includes("invalid_state")) return "Esta ação não está disponível no estado atual.";
  if (text.includes("project_not_open")) return "Este projeto não está recebendo propostas.";
  if (text.includes("already_proposed")) return "Você já tem uma proposta ativa neste projeto.";
  if (text.includes("cannot_review_own_project")) return "Você não pode revisar o seu próprio projeto.";
  if (text.includes("cannot_revoke_self")) return "Você não pode remover o seu próprio acesso.";
  if (error?.code === "23514") return "Algum dado está fora dos limites permitidos.";
  return GENERIC;
}
