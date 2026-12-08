# ADR 0005: equipes, denúncias, comentários e chat (Fases 4, 5 e 6)

**Status:** aceito (decisões D-44 a D-54) e **migrations aplicadas ao projeto remoto** (2026-12-07)  
**Data:** 2026-12-02  
Referências: `docs/specs/teams-moderation-chat.md`, ADR 0003 e 0004.

## Decisões técnicas
- **Mesmo modelo de segurança:** nenhuma escrita direta; tudo por funções `SECURITY DEFINER` que revalidam quem chama e o estado. Funções auxiliares de RLS (`is_team_member`, `is_team_leader`, `has_open_invitation_to`, `owner_sees_team`, `is_conversation_party`, `project_shows_comments`) evitam recursão entre políticas (lição do ADR 0004).
- **Duas migrations:** `20261202100000_teams.sql` (equipes, modalidade, proposta e contratação de equipe) e `20261202110000_reports_comments_chat.sql`. As funções anteriores que mudam (`send_proposal`, `accept_proposal`, `confirm_completion`, `cancel_contract`) foram redefinidas com `create or replace`; nenhuma migration aplicada foi editada.
- **Modalidade por função separada** (`set_project_modality`) em vez de mudar a assinatura de `create_project`/`update_project`, para não quebrar chamadas e testes existentes. A aplicação chama as duas em sequência.
- **Proposta de equipe** reusa `proposals`, com `team_id` e `developer_id` = liderança; a unicidade de proposta ativa por `(projeto, desenvolvedor)` vale para a liderança.
- **Lado do desenvolvedor na contratação:** `is_contract_developer_side` (interna, não concedida à API) decide quem age; em contratação de equipe só a liderança.
- **Sem enumeração de contas:** `invite_to_team` não falha nem muda a resposta quando o e-mail não existe ou não é de desenvolvedor.
- **Chat auditado:** `staff_read_reported_conversation` exige 2FA, denúncia aberta de uma mensagem da conversa e grava auditoria a cada chamada. Como a tela do moderador chama a função ao abrir, **recarregar a página gera outra entrada de auditoria** (comportamento desejado, mais conservador).
- **Limites por minuto** (comentário 5, mensagem 20) contados no banco.

## Testes
- Banco (PGlite): `teams.db.test.ts` (21) e `moderation-chat.db.test.ts` (21), além dos testes anteriores, que seguem passando.
- Mutação: sem a regra "só a liderança age pela equipe", o teste correspondente quebra.
- Unitários: `teams-reports-chat-logic.test.ts`. E2E: `community-flow.spec.ts` (com axe, *skipped* até aplicar as migrations).

## Limites conhecidos
- E2E, `test:rls` e concorrência real (duas conexões) dependem de aplicar as migrations ao projeto remoto.
- Sem notificações, tempo real, anexos, edição de comentários e mensagens, dissolução de equipe ou troca de liderança.
- A tela de denúncia de mensagem mostra só as 100 mensagens mais recentes da conversa.
