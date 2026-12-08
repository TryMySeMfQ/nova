# Roadmap

Referências: `docs/product/PRD.md`, `docs/product/DECISIONS.md`, `docs/requirements/BUSINESS-RULES.md`.

- O **escopo por fase** (o que entra no beta, pós-lançamento imediato, posterior e fase própria) foi **aprovado** (F-01 a F-10).
- A **ordenação técnica** dentro do beta é proposta por dependência e pode ser ajustada.
- Nenhum requisito aprovado desaparece por ser planejado para fase futura (G-04).
- As fases não têm datas até estimarmos escopo, disponibilidade e dependências.

## Beta aberto (lançamento, D-16)

### Fase 0 — Decisões e fundação
- Salvar o PRD v1.0 no repositório e fechar as questões bloqueantes.
- Definir design system e tokens acessíveis (Q17).
- Criar repositório e aplicação (Q16). Configurar CI e qualidade.

### Fase 1 — Identidade e perfis
- Cadastro 18+ (autodeclarado, Q11), login por e-mail/senha e verificação de e-mail.
- 2FA obrigatório para staff.
- Perfil com papel único da conta, com privacidade (Q6).
- Habilidades e portfólio.

### Fase 2A — Fundação mínima de staff (pré-requisito da 2B, D-25)
Como todo projeto passa por revisão prévia de moderador antes de ficar público, esta parte da moderação vem **antes** dos projetos. Especificação: `docs/specs/projects-proposals.md`.
- Papéis de moderador e administrador, separados do papel da conta (Q25).
- 2FA obrigatório para staff (F-09).
- Fila de revisão de projetos (aprovar e rejeitar) e log de auditoria.

### Fase 2B — Projetos e propostas individuais
- Criar, editar e enviar projeto para revisão (todo projeto é remunerado, D-23; vagas de 1 a 10, D-24).
- Projeto aprovado por moderador fica público; listar, filtrar e visualizar.
- Enviar e retirar proposta (só mensagem, sem edição, D-26); o contratante dono analisa as propostas.

### Fase 3 — Contratação
**Implementada (migrations aplicadas ao remoto em 2026-12-07).** Especificação: `docs/specs/contracting.md`.
- Aceitar proposta (transacional, respeitando vagas).
- Registrar a contratação e seus participantes.

### Fase 4 — Equipes e propostas de equipe
**Implementada (migrations aplicadas ao remoto em 2026-12-07).** Ver `docs/specs/teams-moderation-chat.md`.
Só depois de o fluxo individual estar estável.
- Criar equipe, convidar integrantes, convites com expiração.
- Projetos de modalidade equipe e propostas em nome da equipe.

### Fase 5 — Moderação e administração (complemento da Fase 2A)
**Implementada (migrations aplicadas ao remoto em 2026-12-07).** Ver `docs/specs/teams-moderation-chat.md`.
- Denúncias, fila de moderação de denúncias e painel completo com administrador e moderador (D-14).
- A fundação de staff, a fila de revisão de projetos e o log de auditoria já existem desde a Fase 2A.

### Fase 6 — Comunicação
**Implementada (migrations aplicadas ao remoto em 2026-12-07).** Ver `docs/specs/teams-moderation-chat.md`.
Depende da Fase 5, pois chat e comentários precisam de denúncia e controle de acesso desde o início.
- Comentários em projetos (F-02).
- Chat privado 1:1 (F-01).

### Gate para o beta aberto
- Termos de uso, política de privacidade e canal de denúncia.
- Revisão jurídica e LGPD, incluindo a idade autodeclarada (Q11) e retenção (Q18).
- Medidas contra abuso e spam definidas (rate limit e verificação).

## Assistente de IA (D-61 a D-64)
**Implementado; migration do catálogo aplicada ao remoto (2026-12-07); ainda não verificado com um modelo real.** Ver `docs/specs/ai-assistant.md`.
- Conversa, catálogo de habilidades, rascunho estruturado, confirmação explícita antes de salvar.
- Verificado com o Gemini real em 2026-12-07 (ADR 0006, adendo). O roteiro manual (seção 15 da spec) foi cumprido com o Gemini. Pendente: chave da Anthropic para a reserva (fallback ao vivo, com limite de gasto no provedor).

## Pós-lançamento imediato
- Avaliações bilaterais (F-06): **implementadas, migrations aplicadas ao remoto (2026-12-07).** Ver `docs/specs/reviews-notifications.md` (D-57 a D-60).
- Notificações (F-06): tabela e gatilhos no banco, **sem aprovação nem tela**; pendentes de decisão (`docs/specs/reviews-notifications.md`, seção 6).

## Pós-lançamento posterior
- Tarefas e progresso (F-05).

## Pós-lançamento, fase a definir
- Chat em grupo (F-03).
- Login com Google e GitHub (F-08).
- 2FA opcional para usuários (F-09).

## Fase própria
- Gamificação (F-07): **implementada** (D-65 a D-70, ADR 0007): XP, 6 níveis privados, 10 medalhas, missões e desafios com prazo, antiabuso, `/progresso` e `/admin/gamificacao`. Ver `docs/specs/gamification.md`. Ficam para depois: conquistas (agrupamento de medalhas), recompensa em medalha nos desafios e administração do catálogo de medalhas.

## Futuro (sem fase)
- Verificação de identidade por documentos (D-13).
- Pagamentos, carteira e escrow, com especificação e revisão jurídica (D-08).
- Aplicativo nativo e PWA (D-17).
- Recomendação por IA, ranking avançado e verificação automática de competências (PRD).
- Processo de disputas (Q15).
