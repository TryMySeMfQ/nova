# ADR 0003: staff mínimo, projetos e propostas (Fases 2A e 2B)

**Status:** aceito (decisões D-30 a D-35) e **migrations aplicadas ao projeto remoto** (2026-12-07)  
**Data:** 2026-11-27  
Referências: `docs/specs/projects-proposals.md`, `docs/product/DECISIONS.md` (D-23 a D-26).

## Decisões técnicas
- **Todas as escritas por funções no banco.** Projetos, revisões e propostas não aceitam `INSERT`, `UPDATE` ou `DELETE` direto de nenhum papel de API. As funções (`create_project`, `update_project`, `submit_project`, `close_project`, `cancel_project`, `review_project`, `send_proposal`, `withdraw_proposal`, `grant_staff_role`, `revoke_staff_role`) são `SECURITY DEFINER` com `search_path` fixo e revalidam quem chama e o estado atual. Isso concentra a máquina de estados no banco.
- **2FA de staff verificado no banco.** `has_staff_access()` exige o claim `aal = 'aal2'` do JWT, além de estar em `staff_members`. A aplicação só melhora a experiência (redireciona para ativar o 2FA).
- **Motivo de rejeição fora da linha pública.** Fica em `project_reviews`, visível ao dono do projeto e ao staff.
- **Visibilidade de perfis** (D-35): políticas extras em `profiles` para que o dono veja quem propôs, logados vejam o dono de projeto publicado e o moderador veja o dono de projeto em revisão.
- **Auditoria:** `audit_log` só recebe inserções por funções internas; leitura só por administrador com 2FA.
- **Busca:** `tsvector` gerado com configuração `portuguese` e índice GIN.
- **TOTP:** `supabase.auth.mfa` (enroll, challengeAndVerify). QR code e chave exibidos uma única vez.

## Testes de banco sem Docker
`@electric-sql/pglite` 0.6.0 (dev). `tests/db/harness.ts` recria o mínimo do Supabase (papéis `anon`, `authenticated`, `service_role`, schema `auth`, `auth.uid()` e `auth.jwt()`), aplica todas as migrations e executa consultas "como" cada papel com claims JWT. Roda em `npm test` e no CI.
- **Cobre:** SQL, privilégios, RLS, funções e transições de estado (62 testes).
- **Não cobre:** Supabase Auth, PostgREST e configurações do projeto remoto. Isso fica em `tests/rls` (contra o projeto de dev).
- Verificado com mutação: remover a exigência de `aal2` quebra 9 testes; tornar rascunhos públicos quebra 5.

## Lições
- Este projeto do Supabase **não concede privilégios de tabela ao `service_role`** por padrão. Toda migration nova concede explicitamente (`select, insert, update, delete`) a `service_role`.
- Perfis de desenvolvedor são públicos por padrão (D-06), então um teste de "perfil privado" precisa desativar `is_public` antes.

## Pendências
- Aplicar as migrations ao projeto de dev e rodar os testes remotos e E2E do fluxo.
- Q22 a Q27 foram resolvidas (D-30 a D-35).
- Aceitar proposta e contratação (Fase 3) ainda não existe. A tela do contratante avisa isso.
- Notificações ainda não existem: contratante e desenvolvedor precisam voltar à página para ver decisões.
- Rate limit de propostas e de projetos continua sem implementação própria.
