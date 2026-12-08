# Arquitetura

**Referências:** `docs/product/PRD.md`, `docs/product/DECISIONS.md`, `docs/architecture/DATABASE.md`, `docs/architecture/AUTHORIZATION.md`.

## Estilo
Monólito modular em Next.js. Evitar microserviços no lançamento.

## Estrutura de pastas (com `src/`)
```
src/
  app/            rotas, layouts e páginas (grupos: marketing, auth, app, admin)
  features/       módulos de domínio: componentes, ações, consultas, schemas e policies
  components/     componentes compartilhados de UI
  lib/            clientes (Supabase) e utilitários transversais
  services/       integrações externas (e-mail, SMS, observabilidade)
  types/          tipos compartilhados
supabase/
  migrations/     evolução do banco versionada
  tests/          testes de RLS
tests/e2e/        testes ponta a ponta
docs/
```
`features` contém a lógica e o acesso a dados do domínio. `services` é só para integrações externas, para evitar sobreposição entre as duas camadas.

## Módulos e fases
| Módulo | Escopo | Fase |
|---|---|---|
| identity | autenticação, perfil, papel da conta | Beta |
| talent | habilidades e portfólio | Beta |
| projects | publicação, busca, detalhe, comentários | Beta |
| proposals | candidatura individual e de equipe, análise | Beta |
| contracts | registro de contratação e participantes | Beta |
| teams | equipes e convites | Beta |
| messaging | chat privado 1:1 | Beta |
| moderation | denúncias e moderação | Beta |
| admin | painel de staff com administrador e moderador | Beta |
| reputation | avaliações bilaterais | Pós-lançamento imediato |
| notifications | notificações | Pós-lançamento imediato |
| tasks | tarefas e progresso | Pós-lançamento posterior |
| messaging (grupo) | chat em grupo | Após o lançamento |
| ai | Assistente Nova: conversa, tools de leitura, saída estruturada e salvamento de rascunho com confirmação (`docs/specs/ai-assistant.md`) | Implementado, aguardando verificação com modelo real |
| gamification | XP, níveis, medalhas, missões e desafios com prazo (`docs/specs/gamification.md`, ADR 0007) | Implementado; telas `/progresso` e `/admin/gamificacao` |

Todos os módulos acima são requisitos aprovados; o adiamento de implementação não os remove do escopo (G-04).

## Diretrizes
- Componentes de servidor por padrão; componentes de cliente apenas quando necessário.
- Acesso a dados encapsulado em funções de servidor dentro de cada `feature`.
- Validar entradas com Zod no limite de confiança.
- Não expor chaves privadas no browser.
- Tratar erros de forma consistente.
- Operações críticas são transacionais no banco (funções RPC), por exemplo aceitar proposta.
- Evitar lógica de negócio dentro de componentes visuais.
- Não implementar APIs públicas sem autenticação, autorização, rate limiting e validação.

### Diretrizes técnicas propostas (a ratificar em ADR)
- RLS como barreira principal; dados acessados com o JWT do usuário; service-role em módulo `server-only`, restrita a tarefas administrativas.
- Chat com Supabase Realtime, com autorização por canal alinhada ao RLS.
- Autenticação com provedores previstos em D-12, conforme as fases (F-08, F-09).

## Decisões técnicas pendentes (recomendações, não aprovadas)
| Decisão | Recomendação |
|---|---|
| Server Actions × Route Handlers | Server Actions para a UI; Route Handlers só para webhooks e integrações |
| Biblioteca de formulários | `react-hook-form` com resolver do Zod, padrão do shadcn/ui (justificar ao adicionar) |
| E-mail transacional | Decidir na fase de identidade |
| SMS (verificação de telefone) | Depende da Q12 |
| Observabilidade | Decidir antes do beta aberto |
| Armazenamento de rate limit | Decidir na fase de identidade |
| Política de cache e revalidação | Definir junto com busca e listagem |
| Hospedagem e domínio | Não decidido; deploy só com autorização |
