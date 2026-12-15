import { MAX_PROFILE_SKILLS, MAX_PROJECT_SKILLS } from "@/features/skills/constants";

const GENERIC ="Não foi possível concluir agora. Tente novamente em instantes.";

/**
 * Turns an error raised by one of the database functions into a message safe
 * to show. The raw message is never shown to the user.
 */
export function messageForDbError(error: { message?: string; code?: string } | null): string {
  const text = error?.message ?? "";
  if (text.includes("forbidden") || error?.code === "42501") {
    return "Você não tem permissão para esta ação.";
  }
  if (text.includes("incomplete_team_profile")) return "Para publicar a equipe, escreva uma descrição de pelo menos 20 caracteres.";
  if (text.includes("already_invited")) return "Você já convidou esta pessoa ou equipe para este projeto. Aguarde a resposta.";
  if (text.includes("too_many_invitations")) return "Este projeto já tem 20 convites aguardando resposta. Cancele algum para convidar outro.";
  if (text.includes("invalid_message")) return "A mensagem deve ter de 2 a 500 caracteres.";
  if (text.includes("avatar_locked")) return "Esta cor ou moldura ainda não foi desbloqueada.";
  if (text.includes("team_full")) return "A equipe já tem o número máximo de integrantes (10).";
  if (text.includes("cannot_remove_leader")) return "A liderança da equipe não pode ser removida.";
  if (text.includes("invalid_target")) return "Escolha outra pessoa: só integrantes atuais da equipe podem assumir a liderança.";
  if (text.includes("target_not_in_contracts")) {
    return "Esta pessoa não participa de todas as contratações ativas da equipe. Escolha quem participa delas ou conclua as contratações antes.";
  }
  if (text.includes("wrong_modality")) {
    return "Este projeto aceita outro tipo de proposta (individual ou de equipe).";
  }
  if (text.includes("rate_limited") || error?.code === "54000") {
    return "Você fez muitas ações em pouco tempo. Aguarde um instante e tente de novo.";
  }
  if (text.includes("already_reported")) return "Você já tem uma denúncia aberta sobre este item.";
  if (text.includes("conversation_closed")) return "Esta conversa está encerrada porque a proposta não está mais ativa.";
  if (text.includes("project_not_open")) return "Este projeto não está recebendo propostas ou comentários.";
  if (text.includes("reason_required")) return "Explique o motivo com pelo menos 10 caracteres.";
  if (text.includes("no_slots_left")) return "Todas as vagas deste projeto já foram preenchidas.";
  if (text.includes("project_has_contract")) {
    return "Este projeto tem uma contratação ativa. Cancele a contratação antes de editar ou cancelar o projeto.";
  }
  if (
    text.includes("project_not_found") ||
    text.includes("proposal_not_found") ||
    text.includes("contract_not_found") ||
    text.includes("team_not_found") ||
    text.includes("invitation_not_found") ||
    text.includes("transfer_not_found") ||
    text.includes("conversation_not_found") ||
    text.includes("comment_not_found") ||
    text.includes("report_not_found") ||
    text.includes("target_not_found") ||
    text.includes("event_not_found") ||
    text.includes("challenge_not_found") ||
    text.includes("badge_not_found") ||
    text.includes("user_not_found") ||
    text.includes("measure_not_found") ||
    text.includes("task_not_found")
  ) {
    return "Não encontramos o item solicitado.";
  }
  if (text.includes("invalid_state")) return "Esta ação não está disponível no estado atual.";
  if (text.includes("project_not_open")) return "Este projeto não está recebendo propostas.";
  if (text.includes("already_proposed")) return "Você já tem uma proposta ativa neste projeto.";
  if (text.includes("cannot_review_own_project")) return "Você não pode revisar o seu próprio projeto.";
  if (text.includes("cannot_revoke_self")) return "Você não pode remover o seu próprio acesso.";
  if (text.includes("contract_not_completed")) return "A contratação precisa estar concluída para ser avaliada.";
  if (text.includes("review_window_closed")) return "O prazo de 14 dias para avaliar esta contratação terminou.";
  if (text.includes("already_reviewed")) return "Você já avaliou esta pessoa nesta contratação.";
  if (text.includes("invalid_reviewee")) return "Você não pode avaliar esta pessoa nesta contratação.";
  if (text.includes("invalid_rating")) return "Escolha uma nota de 1 a 5.";
  if (text.includes("challenge_starts_in_the_past")) return "O início do desafio não pode estar no passado.";
  if (text.includes("challenge_already_ended")) return "Este desafio já terminou.";
  if (text.includes("already_reversed")) return "Este evento de XP já foi estornado.";
  if (text.includes("too_many_project_skills")) return `Você pode escolher no máximo ${MAX_PROJECT_SKILLS} tecnologias.`;
  if (text.includes("too_many_skills")) return `Você pode escolher no máximo ${MAX_PROFILE_SKILLS} habilidades.`;
  if (text.includes("invalid_skills")) {
    return "Alguma habilidade ou tecnologia escolhida não existe mais. Recarregue a página e tente de novo.";
  }
  if (text.includes("invalid_difficulty")) return "Escolha um nível válido.";
  if (text.includes("too_many_filters")) return "Escolha no máximo 5 tecnologias para filtrar.";
  if (text.includes("unauthenticated")) return "Entre para usar este filtro.";
  if (text.includes("justification_required")) return "A justificativa deve ter de 10 a 1000 caracteres.";
  if (text.includes("expiry_required")) return "Restrição ou suspensão temporária precisa de uma data de término.";
  if (text.includes("cannot_target_self")) return "Você não pode aplicar uma medida a si mesmo.";
  if (text.includes("already_appealed")) return "Esta medida já foi contestada.";
  if (text.includes("appeal_text_required")) return "Escreva a contestação com pelo menos 10 caracteres.";
  if (text.includes("invalid_assignee")) return "Escolha um responsável que faça parte desta contratação.";
  if (error?.code === "23514") return "Algum dado está fora dos limites permitidos.";
  return GENERIC;
}
