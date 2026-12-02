# Nova

**Seu talento merece uma oportunidade.**

A Nova é uma plataforma brasileira que conecta jovens talentos de tecnologia a projetos, profissionais, equipes e oportunidades reais. Contratantes publicam projetos remunerados; desenvolvedores e equipes enviam propostas; as partes se contratam, conversam, se avaliam e contam com moderação.

> **Estado:** beta em desenvolvimento. O código das fases 0 a 6, as avaliações e o Assistente de IA está pronto e testado automaticamente. **Ainda não há deploy público**, e as migrations das fases 2 a 6 estão no repositório mas **não foram aplicadas ao banco remoto**. Ver [Estado do projeto](#estado-do-projeto).

## Funcionalidades
| Área | O que existe |
|---|---|
| Identidade | Cadastro (18+ autodeclarado), login, verificação de e-mail, recuperação de senha, perfil com privacidade |
| Projetos e propostas | Criar, editar e enviar projeto para revisão da moderação; listar e filtrar; propostas individuais; contratação transacional respeitando vagas |
| Equipes | Equipes, convites com validade, projetos e propostas de equipe |
| Comunicação | Comentários em projetos e chat privado 1:1 ligado a propostas |
| Moderação | Denúncias, fila de moderação, painel de staff com 2FA obrigatório e log de auditoria |
| Reputação | Avaliações bilaterais de contratações concluídas, média no perfil público |
| **Assistente Nova (IA)** | Conversa com o contratante, consulta o catálogo de habilidades e monta um rascunho de projeto; **salvar exige confirmação explícita** e nunca publica |

Fora do escopo por enquanto: pagamentos (a Nova não processa pagamentos), gamificação (há uma [proposta de especificação](docs/specs/gamification.md)) e notificações.

## Stack
Next.js (App Router, Cache Components), React, TypeScript, Tailwind CSS e shadcn/ui, Supabase (Auth, PostgreSQL, RLS), Zod, Vitest e Playwright. IA: SDK oficial da Anthropic, só no backend.

## Como rodar
**Pré-requisitos:** Node.js 24 (o CI usa 24), Git e uma conta Supabase. No Windows, veja [`docs/SETUP-WINDOWS.md`](docs/SETUP-WINDOWS.md).

```bash
npm install            # também instala os hooks do Husky (script "prepare")
cp .env.example .env.local   # no PowerShell: Copy-Item .env.example .env.local
# preencha .env.local (tabela abaixo)
npm run dev            # http://localhost:3000
```

### Variáveis de ambiente
Todas ficam em `.env.local` (ignorado pelo Git). **Nunca** use o prefixo `NEXT_PUBLIC_` em segredos.

| Variável | Obrigatória | Para quê |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | sim | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sim | Chave pública (publishable) do Supabase |
| `NEXT_PUBLIC_SITE_URL` | só em produção | URL pública do site, usada nos links dos e-mails |
| `SUPABASE_SERVICE_ROLE_KEY` | sim (servidor) | Chave de serviço; só em código de servidor |
| `ANTHROPIC_API_KEY` | para o assistente | Chave do provedor de LLM. Sem ela só o assistente fica indisponível |
| `AI_MODEL` | não | Modelo do assistente (padrão `claude-opus-5-5`) |
| `AI_CONFIRMATION_SECRET` | para o assistente | Segredo (32+ caracteres) que assina as confirmações de salvamento |

### Banco de dados
As migrations estão em `supabase/migrations/` e **nunca devem ser editadas depois de aplicadas** (crie uma nova). Para aplicar no projeto de desenvolvimento: `powershell -ExecutionPolicy Bypass -File scripts/apply-migrations.ps1` (pede login e senha do banco, mostra o que será aplicado e pergunta antes de aplicar).

## Scripts
| Comando | Faz |
|---|---|
| `npm run dev` / `build` / `start` | Desenvolvimento, build e servidor de produção |
| `npm run lint` / `typecheck` | ESLint e TypeScript |
| `npm test` | Testes unitários, de banco (PGlite, sem Docker) e **evals** |
| `npm run eval` | Só as evals do assistente (modelo simulado, sem custo) |
| `npm run e2e` | Playwright (com axe de acessibilidade) |
| `npm run test:rls` | Testes de RLS contra o banco remoto (exige as migrations aplicadas) |
| `npm run check` | Lint, typecheck, testes e build: o que o CI roda |

## Qualidade e entrega
- **Husky:** `pre-commit` roda lint e typecheck; `pre-push` roda os testes. Não use `--no-verify`.
- **CI** (`.github/workflows/ci.yml`): lint, typecheck, testes (inclui as evals), build e E2E, com permissões mínimas.
- **Revisor de PRs** (`.github/workflows/pr-review.yml`): um agente Claude lê cada PR e comenta (só leitura; ignora forks e rascunhos). Precisa do secret `ANTHROPIC_API_KEY` no GitHub; sem ele, é ignorado.
- **Testes:** unitários e de componentes, banco com PGlite (migrations, RLS e funções), E2E e evals. Rode `npm run check` antes de abrir um PR.

## Assistente Nova (IA)
Detalhes em [`docs/specs/ai-assistant.md`](docs/specs/ai-assistant.md) e [`docs/adr/0006-ai-assistant.md`](docs/adr/0006-ai-assistant.md).
- **Onde:** `/meus-projetos/assistente` (só contratantes), com rotas em `/api/ai/project-assistant`.
- **Como é seguro:** o modelo só tem uma tool de **leitura** (`get_skill_catalog`). Salvar é feito pelo backend com um token de confirmação emitido pelo servidor, preso ao usuário e aos dados, de uso único. O assistente usa a sessão do usuário (RLS), nunca a chave de serviço. Texto de usuário é tratado como dado não confiável. Limites: 5 iterações, 60 000 tokens e 45 s por execução; 10 turnos por pessoa a cada 10 minutos.
- **Evals:** `npm run eval` (26 casos com modelo simulado: tool correta, limite do loop, saída estruturada, injeção, falha de tool, falhas do provedor, logs e confirmação).
- **Antes de abrir ao público:** configure um **limite de gasto** no provedor.

## Segurança
RLS em todas as tabelas, escritas por funções `SECURITY DEFINER` que revalidam quem chama, 2FA obrigatório para staff, chave de serviço só no servidor, validação de entrada com Zod, cabeçalhos de segurança básicos e CI com privilégio mínimo. Detalhes e riscos aceitos em [`docs/quality/SECURITY.md`](docs/quality/SECURITY.md). Pendências conhecidas: CSP com nonce, limite de uso persistente, revisão jurídica e LGPD.

## Estrutura
```
src/app/            rotas (App Router) e /api
src/features/       módulos: identity, projects, contracts, teams, reports, comments, chat, reviews, staff, ai
src/components/     UI compartilhada (shadcn/ui), formulários e layout
src/lib/            Supabase (clientes e proxy) e variáveis de ambiente validadas
supabase/migrations/ schema, RLS e funções (versionados)
tests/              unit, db (PGlite), rls, e2e e evals
docs/               PRD, decisões, regras de negócio, arquitetura, specs, ADRs, deploy e pitch
scripts/            utilitários (aplicar migrations)
```

## Estado do projeto
| Item | Situação |
|---|---|
| Código das fases 0 a 6, avaliações e assistente | Pronto; testes automáticos passando |
| Migrations das fases 2 a 6, avaliações, notificações e catálogo | No repositório; **não aplicadas** ao banco remoto |
| Assistente com modelo real | **Não verificado** (evals usam modelo simulado); roteiro na spec |
| Deploy público | **Não feito** ([`docs/DEPLOY.md`](docs/DEPLOY.md)) |
| Notificações | Banco pronto, sem tela nem decisão aprovada |
| Gamificação | Proposta de especificação aguardando aprovação |
| Gate do beta | Termos e privacidade provisórios; revisão jurídica e LGPD pendentes |

## Documentação
| Assunto | Documento |
|---|---|
| Requisitos de produto (referência principal) | [`docs/product/PRD.md`](docs/product/PRD.md) |
| Decisões aprovadas | [`docs/product/DECISIONS.md`](docs/product/DECISIONS.md) |
| Regras de negócio e questões em aberto | [`docs/requirements/BUSINESS-RULES.md`](docs/requirements/BUSINESS-RULES.md) |
| Arquitetura, dados e autorização | [`docs/architecture/`](docs/architecture) |
| Segurança e privacidade | [`docs/quality/SECURITY.md`](docs/quality/SECURITY.md) |
| Design | [`docs/design/DESIGN-SYSTEM.md`](docs/design/DESIGN-SYSTEM.md) |
| Especificações por módulo e ADRs | [`docs/specs/`](docs/specs), [`docs/adr/`](docs/adr) |
| Roadmap e histórico | [`docs/roadmap/ROADMAP.md`](docs/roadmap/ROADMAP.md), [`docs/CHANGELOG.md`](docs/CHANGELOG.md) |
| Deploy | [`docs/DEPLOY.md`](docs/DEPLOY.md) |
| Pitch | [`docs/pitch/ROTEIRO.md`](docs/pitch/ROTEIRO.md) |

Em caso de divergência, o PRD prevalece; corrija o documento errado.

## Princípios
Interface em português do Brasil; código, arquivos e commits em inglês. Não inventar regras de negócio nem usar dados fictícios como reais. Não expor segredos no frontend ou no Git. Toda alteração de banco por migration. Toda funcionalidade importante com critérios de aceitação e testes. Nenhum requisito aprovado some por ser de fase futura. Sem pagamentos, custódia ou disputas antes de especificação própria e revisão jurídica. Regras de trabalho com o Claude Code: [`CLAUDE.md`](CLAUDE.md) e [`AGENTS.md`](AGENTS.md).
