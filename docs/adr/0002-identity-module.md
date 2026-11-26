# ADR 0002: módulo de identidade (cadastro, login, perfil) e site público

**Status:** aceito (decisões D-27 a D-29, ver `docs/specs/identity.md`)  
**Data:** 2026-11-26

## Contexto
Primeira entrega funcional da Nova: site público, cadastro, login e perfil, sobre a base descrita na ADR 0001.

## Decisões técnicas
- **Estrutura:** `src/features/identity/` (schemas, actions, `server/session.ts`, `server/queries.ts`, componentes). Telas em `src/app/*`. Componentes compartilhados em `src/components/form` e `src/components/layout`.
- **Mutações:** Server Actions com `useActionState`. Validação com Zod no servidor. Identidade sempre da sessão (`getClaims`).
- **Cache Components (Next 16):** toda leitura de sessão ou `searchParams` fica dentro de `<Suspense>`. O Next pré-renderiza o shell de cada página (renderização parcial). Um `try/catch` amplo em torno de `cookies()` quebra esse mecanismo; `AuthNav` captura **somente** `EnvValidationError`.
- **`connection()` no cliente de servidor:** o Supabase valida a sessão com `Date.now()`, que o Next não aceita durante a pré-renderização (aparecia como "1 Issue" em desenvolvimento). `createClient` de `src/lib/supabase/server.ts` chama `await connection()` antes de ler cookies, então todo uso é só em tempo de requisição.
- **Confirmação de e-mail e recuperação:** rota `GET /auth/confirm` aceita `code` (PKCE, templates padrão) e `token_hash` + `type` (entre dispositivos, templates personalizados). O parâmetro `next` passa por `safeNext`.
- **URL do site:** `NEXT_PUBLIC_SITE_URL` (opcional em dev, obrigatória em produção). Não se usa o cabeçalho `Host` para montar links de e-mail.
- **Banco:** uma migration (`20261126180000_identity_profiles.sql`). Gatilho `SECURITY DEFINER` cria o perfil e valida 18+ e papel no banco. Escrita limitada por privilégio de coluna (RLS não restringe colunas).
- **Rate limit:** nenhum no app (lacuna conhecida).

## Dependências adicionadas
- `@axe-core/playwright` 4.14.1 (dev): verificação automática de acessibilidade (WCAG 2.2 AA, D-19) no navegador real.
- Componentes shadcn: Textarea, Checkbox, RadioGroup e Alert (sem pacotes novos).

## Ajustes sobre o código gerado
- `checkbox.tsx` e `radio-group.tsx` do shadcn usavam `data-checked:`, mas o Radix emite `data-state="checked"`. Trocado por `data-[state=checked]:`; sem isso a caixa marcada não receberia a cor do estado.
- `vitest.setup.ts`: stub de `ResizeObserver` (ausente no jsdom).
- `playwright.config.ts`: carrega `.env.local` quando existir e define um segundo projeto (`mobile`, Pixel 7). Testes que dependem do Supabase são pulados quando ele não está configurado (CI).

## Testes
- Unitários (Vitest): schemas, redirecionamento seguro, Server Actions com Supabase simulado, formulários (acessibilidade), migration (verificação estática) e fronteiras de segurança.
- E2E (Playwright, desktop e celular): site público, validação de formulários, axe em 6 páginas, e fluxos contra o Supabase real quando configurado.
- RLS: `npm run test:rls` (`tests/rls/identity.rls.test.ts`) cria usuários temporários no projeto de dev e os apaga ao final. Requer a migration aplicada. Não roda no CI.

## Pendências
- Aplicar a migration no projeto de dev e rodar `npm run test:rls`.
- Provedor de e-mail, rate limit, termos e privacidade revisados, revisão jurídica (Q11, Q18).
- Teste manual do fluxo completo com e-mail real e com leitor de tela.
