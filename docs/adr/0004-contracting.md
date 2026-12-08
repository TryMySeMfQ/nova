# ADR 0004: contratação individual (Fase 3)

**Status:** aceito (decisões D-36 a D-43) e **migrations aplicadas ao projeto remoto** (2026-12-07)  
**Data:** 2026-12-01  
Referências: `docs/specs/contracting.md`, `docs/product/DECISIONS.md`, ADR 0003.

## Decisões técnicas
- **Duas migrations.** `20261201100000_contracting_enums.sql` só adiciona valores de enum (não podem ser usados na transação que os cria). `20261201110000_contracts.sql` traz tabelas, funções e RLS. As migrations já existentes não foram alteradas: as funções da Fase 2B que mudam (`update_project`, `cancel_project`, `withdraw_proposal`) foram redefinidas com `create or replace`.
- **Todas as escritas por funções `SECURITY DEFINER`**, como na Fase 2B: `shortlist_proposal`, `reject_proposal`, `accept_proposal`, `confirm_completion`, `cancel_contract`. Nenhum papel de API escreve nas tabelas.
- **Aceitar proposta** trava a linha do projeto antes da proposta (ordem fixa de bloqueio), confere estado, vagas e dono, cria contratação e participante, marca a proposta e, na última vaga, move o projeto para `in_progress` e rejeita as demais propostas ativas (D-39).
- **Instantâneo imutável** (`terms_snapshot`, jsonb): um gatilho `BEFORE UPDATE` impede alterar `terms_snapshot`, `project_id`, `proposal_id` e `client_id`, inclusive pelo dono do banco.
- **Unicidade de proposta ativa** passa a cobrir `pending`, `shortlisted` e `accepted` (D-43): impede propor de novo e ser contratado duas vezes.
- **Moderador não lê contratações.** Não há política para staff; acesso a conteúdo privado virá pela denúncia, com auditoria (Fase 5).
- **Auditoria:** só `cancel_contract` grava em `audit_log` (autor e lado, sem o texto do motivo).
- **Contratação fora de `profile_private`:** as partes só enxergam o nome público uma da outra (nova política em `profiles`).

## Lição: recursão de RLS
Políticas que consultam tabelas que, por sua vez, têm políticas que consultam a primeira (`projects` ↔ `proposals`, `contracts` ↔ `contract_participants`) geram recursão infinita. Resolvido com funções auxiliares `SECURITY DEFINER` estáveis (`is_contract_client`, `has_proposal_on`), concedidas só a `authenticated`.

## Visibilidade após a publicação
O autor de uma proposta passa a ler o projeto nos estados `published`, `in_progress`, `completed`, `closed` e `cancelled`, mas **não** em `in_review` ou `rejected`: um texto editado ainda não aprovado não pode aparecer.

## Testes
- 33 testes de banco novos (`tests/db/contracts.db.test.ts`): estados, vagas (1 a 10), proposta de outros, papéis, RLS por papel (incluindo staff e visitante), imutabilidade, confirmação mútua e idempotência, cancelamento auditado, regras de edição e cancelamento do projeto.
- Mutação: sem a checagem de dono, 1 teste quebra; sem a checagem de vagas, o teste que força um estado inconsistente quebra (a checagem é uma segunda barreira, pois o estado `in_progress` bloqueia antes).
- Unitários (`tests/unit/contracts-logic.test.ts`) e E2E (`tests/e2e/contracting-flow.spec.ts`, com axe; fica *skipped* até as migrations serem aplicadas).

## Limites conhecidos
- **Concorrência real não é testada.** O PGlite roda em uma única conexão. A proteção contra duas aceitações simultâneas é o bloqueio de linha (`FOR UPDATE`) no projeto; precisa de teste com duas conexões contra o banco remoto.
- E2E e `npm run test:rls` da Fase 3 dependem de aplicar as migrations.

## Pendências
- Aplicar as migrations 2A, 2B e 3 ao projeto de dev e rodar E2E e RLS remotos.
- Notificações (o desenvolvedor só vê a decisão ao voltar), rate limit, avaliações e denúncias seguem em fases futuras.
- Um projeto `in_progress` cujas contratações foram todas canceladas só pode ser cancelado (D-41).
