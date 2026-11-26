# ADR 0001 — Base da aplicação

**Status:** aceito (etapas 0.2 e 0.3)  
**Data:** 2026-11-26

## Contexto
Primeira base de código do Nova, sem funcionalidades. Local do app: a própria pasta do projeto (Q16, resolvida em 2026-11-26).

## Decisão
Aplicação criada com `create-next-app` (TypeScript, ESLint, Tailwind CSS, App Router, `src/`, alias `@/*`, npm), em pasta temporária e mesclada ao projeto sem sobrescrever os documentos do kit.

## Versões instaladas (verificadas após `npm ci`)
| Pacote | Versão |
|---|---|
| Node.js (ambiente) | 24.19.0 |
| npm (ambiente) | 11.17.0 |
| next | 16.4.6 |
| react / react-dom | 19.3.0 |
| typescript | 5.9.3 |
| tailwindcss | 4.3.3 |
| eslint | 9.39.5 |

### Ferramentas de teste (etapa 0.4, devDependencies)
| Pacote | Versão |
|---|---|
| vitest | 5.1.2 |
| jsdom | 31.0.1 |
| @vitejs/plugin-react | 6.3.0 |
| @testing-library/react | 16.3.3 |
| @testing-library/dom | 10.4.2 |
| @testing-library/jest-dom | 8.0.0 |
| @playwright/test | 1.65.1 |
| @types/node (atualizado de `^20`) | 24.19.4 |

### Validação de ambiente (etapa 0.6, dependencies)
| Pacote | Versão | Motivo |
|---|---|---|
| zod | 4.6.7 | Validação de entradas (stack aprovada) |
| server-only | 0.0.1 | Faz o build falhar se código de servidor for importado no cliente |

Variáveis são validadas **quando lidas** (`getPublicEnv()` e `getServerEnv()`), não no boot, porque o Supabase só é integrado na etapa 0.8 e exigi-las agora quebraria build e CI. As mensagens de erro listam nomes e motivos, nunca valores.

### Design system (etapa 0.7, dependencies)
Inicializado com `shadcn@4.23.1` (`-t next -b radix -p nova`; "Nova" é o nome de um preset do shadcn/ui, sem relação com a marca). Pacotes adicionados por ele: `radix-ui` 1.8.1, `class-variance-authority` 0.7.1, `lucide-react` 1.81.0, `tw-animate-css` 1.4.0, `shadcn` 4.23.1 (fornece `shadcn/tailwind.css`) e `cn` 0.5.2 (substitui `clsx` + `tailwind-merge`; verificado no registro do npm que o repositório é `shadcn-ui/cn`).

- Componentes: Button, Input, Label, Card, Skeleton (`src/components/ui`).
- Os tokens neutros do preset foram **substituídos** pelos do Nova em `src/app/globals.css` (dark padrão). Tokens de `chart` e `sidebar` foram removidos por não terem uso; o CLI os adiciona de novo se um componente precisar.
- `layout.tsx`: `lang="pt-BR"`, classe `dark`, título e descrição do Nova.
- Tipografia final continua pendente; mantida a fonte Geist do gerador.

### Supabase (etapa 0.8, dependencies)
| Pacote | Versão |
|---|---|
| @supabase/supabase-js | 2.119.2 |
| @supabase/ssr | 0.12.7 |

Projeto remoto **de desenvolvimento** (região escolhida pelo responsável). O Supabase local não é usado por enquanto: o Docker Desktop não inicia neste PC (hipervisor/WSL2 ausente). Consequência: testes de RLS com pgTAP não rodam até o Docker funcionar ou até existir um banco de teste remoto.

- **Variáveis:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (nome atual do Supabase, no lugar de `ANON_KEY`) e `SUPABASE_SERVICE_ROLE_KEY` (a *secret key*; o nome foi mantido).
- **Clientes** (`src/lib/supabase/`): `client.ts` (navegador, só chave pública), `server.ts` (sessão do usuário, RLS ativa, `server-only`), `admin.ts` (secret key, **ignora RLS**, `server-only`, uso restrito) e `proxy.ts`.
- **`src/proxy.ts`:** no Next 16 a convenção `middleware` foi renomeada para `proxy`. Renova a sessão a cada requisição e repassa os cabeçalhos anti-cache que a biblioteca exige quando grava cookies de autenticação (evita uma CDN servir a sessão de um usuário a outro). **Não autoriza nada.**
- **Sem variáveis:** em desenvolvimento e CI o proxy deixa a requisição passar com aviso; em produção falha com erro claro.
- **`supabase/`:** criado com `npx supabase init` (CLI não adicionada como dependência). O CLI atual gera `config.jsonc`. `migrations/` e `tests/` estão vazias; **nenhuma migration foi criada ou executada** e nenhuma tabela existe.
- **Verificado contra o projeto remoto (somente leitura):** auth health 200; a chave pública não lista usuários (401); a chave secreta lista (0 usuários). Confirmação de e-mail exigida e nenhum provedor externo ativo.

`@types/node` foi alinhado ao Node 24 porque o Vitest 5 exige `@types/node` 22 ou 24+ como peer dependency; o `npm install` falhou com `ERESOLVE` com `^20`, e a opção `--force` não foi usada.

`package-lock.json` é a fonte exata das versões.

## Ajustes sobre o gerado
- Script `typecheck` = `next typegen && tsc --noEmit`: tipos de rota como `LayoutProps` são gerados pelo Next; sem `typegen`, o typecheck falha em clone limpo.
- `.gitignore` do kit mantido e mesclado com as entradas do gerador, mais `.claude/settings.local.json`.
- Bloco do Next.js em `AGENTS.md`: instrui a ler a documentação da versão instalada.

## Pendências
- `eslint@9.39.5` aparece como deprecado no `npm install`. Reavaliar ao atualizar dependências.
- Zod, Supabase e shadcn/ui ainda **não** instalados (etapas seguintes).
- `src/lib/smoke.ts` e os testes `tests/unit/smoke.test.ts` e `tests/e2e/smoke.spec.ts` são só de fumaça; remover `smoke.ts` quando existir o primeiro módulo real em `src/lib`.
- `vitest.config.mts` usa `.mts` para evitar o aviso do Vite sobre ESM em arquivo CommonJS.
- Chromium do Playwright instalado localmente (`npx playwright install chromium`); o CI (etapa 0.5) precisará instalá-lo.
- TypeScript `strict: true` já vem habilitado em `tsconfig.json`.
