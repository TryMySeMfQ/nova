# Banco de dados — modelo conceitual

Banco relacional PostgreSQL via Supabase.

**Este documento é conceitual.** Não é um schema aprovado nem autorização para gerar tabelas. O schema físico e as migrations só são criados depois que o módulo correspondente tiver especificação, matriz de autorização por operação e as questões em aberto resolvidas (`docs/requirements/BUSINESS-RULES.md`, apêndice).

Referências: `docs/product/PRD.md`, `docs/product/DECISIONS.md`, `docs/architecture/AUTHORIZATION.md`.

## Entidades candidatas por fase

Colunas e relacionamentos abaixo são indicativos. Itens marcados *(candidata)* são sugestões técnicas ainda não aprovadas.

### Beta (lançamento)
| Entidade | Finalidade | Observações |
|---|---|---|
| `profiles` | Perfil do usuário, com **papel único da conta** (`developer` ou `client`, D-02) | Evitar duplicar dados de `auth.users` |
| `profile_private` *(candidata)* | Dados não públicos | RLS filtra linhas, não colunas; separar dado público de privado evita vazamento |
| `profile_privacy_settings` *(candidata)* | Controles de privacidade (D-06) | Conteúdo depende de Q6 |
| `terms_acceptances` e declaração de maioridade *(candidata)* | Registrar aceite de termos e autodeclaração de 18+ | A autodeclaração **não comprova idade** (G-03, Q11) |
| `staff_members` *(candidata)* | Administradores e moderadores (D-14) | Sem escrita pelo cliente; matriz em Q13 |
| `audit_log` *(candidata)* | Ações de staff e alterações sensíveis | Somente inserção |
| `skills`, `profile_skills` | Catálogo e habilidades do perfil | `skills` existe (D-64). `profile_skills` (tags do perfil, D-73 a D-75) está **especificada, ainda não criada**: ver `docs/specs/skills-tags.md` e ADR 0008 |
| `portfolio_items` | Portfólio | |
| `projects` | Projetos, com **modalidade** (individual ou equipe, D-04) e **vagas** | Vagas separado de propostas recebidas (G-02, Q3) |
| `project_skills` | Habilidades exigidas | |
| `project_comments` | Comentários em projetos (F-02) | Visibilidade: Q8 |
| `proposals` | Proposta de um desenvolvedor ou de uma equipe (D-03, D-05) | Proponente individual ou equipe; modalidade deve bater com a do projeto |
| `contracts` | Registro da contratação e condições aceitas | Condições: Q4 |
| `contract_participants` *(candidata)* | Participantes da contratação (desenvolvedor, ou equipe e integrantes) | Lacuna identificada: o PRD fala em "participantes" mas não havia entidade |
| `teams`, `team_members`, `team_invitations` | Equipes, membros e convites (D-03) | Papéis e tamanho: Q7. Convites com estado e expiração |
| `conversations`, `conversation_participants`, `messages` | Chat privado 1:1 (F-01) | O modelo deve permitir chat em grupo depois (F-03) sem refazer |
| `reports`, `moderation_actions` *(candidata)* | Denúncias e ações de moderação (D-11) | Alvos: perfis, projetos, propostas, comentários e mensagens (candidatos) |

### Pós-lançamento imediato
| Entidade | Finalidade |
|---|---|
| `reviews` | Avaliações bilaterais ligadas a contratações concluídas, incluindo equipes e integrantes (D-09, F-06) |
| `notifications` | Notificações (F-06). Canais: Q21 |

### Pós-lançamento posterior
| Entidade | Finalidade |
|---|---|
| `tasks` | Tarefas e progresso (F-05) |
| Chat em grupo | Extensão de `conversations` (F-03) |

### Fase própria de gamificação (F-07)
**Implementada** (`20261207100000_gamification.sql`, ADR 0007): `badges` (catálogo, 10 iniciais), `xp_events` (um por fato, estornável), `user_badges` (com `is_public` escolhido pela pessoa), `challenges` (condição de tipo fixo, bônus de 1 a 100 XP) e `gamification_freezes`. Níveis são calculados por função (`gamification_thresholds`), não por tabela; missões são definidas na interface a partir das medalhas. Nenhuma tabela é escrita pela API: gatilhos e `gamification_sync` derivam tudo de fatos. Regras: D-65 a D-70.

### Futuro
Tabelas de verificação por documentos, pagamentos e carteira não existem e dependem de especificação e revisão jurídica própria (D-08, D-13).

## Relacionamentos principais
- `auth.users` 1:1 `profiles`.
- `profiles` (client) 1:N `projects`.
- `projects` N:N `skills` por `project_skills`.
- `projects` 1:N `proposals`; cada proposta tem um proponente (`profiles` developer ou `teams`).
- `proposals` 1:0..1 `contracts` (aceitar proposta gera contratação).
- `contracts` 1:N `contract_participants`.
- `teams` 1:N `team_members` e `team_invitations`.
- `contracts` 1:N `reviews` (um por parte, conforme Q10).
- `conversations` 1:N `messages`.

## Regras de modelagem
- Usar UUID como identificador.
- Incluir `created_at` e `updated_at` onde fizer sentido.
- Usar constraints e índices para integridade (por exemplo, impedir contratar além das vagas, impedir autoavaliação).
- Usar enums ou constraints para estados controlados; documentar mudanças.
- Não armazenar cartão ou credenciais de pagamento.
- Evitar duplicar dados de autenticação do Supabase Auth.
- Migrations SQL pequenas, revisáveis e versionadas. Migration aplicada nunca é editada.
- RLS em toda tabela exposta pela API; SELECT, INSERT, UPDATE e DELETE definidos separadamente.
- Derivar dono e autor de `auth.uid()`, nunca de campo enviado pelo cliente.
- Funções `SECURITY DEFINER` com `search_path` fixo. Views públicas com `security_invoker`.
- Testar políticas com usuários de papéis diferentes (visitante, dono, outro usuário, membro, moderador, administrador).

## Pendências que afetam o modelo
Q1, Q3, Q4, Q5, Q6, Q7, Q8, Q10, Q13, Q18, Q19 e Q20. Detalhes em `BUSINESS-RULES.md`.
