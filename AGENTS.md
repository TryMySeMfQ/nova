# Instruções gerais para agentes de código

- Leia `CLAUDE.md` e os documentos relacionados em `docs/`.
- Siga o PRD e as regras de negócio aprovadas.
- Não invente requisitos, fluxos, status ou permissões.
- Faça uma tarefa por vez e mantenha o escopo solicitado.
- Antes de programar, apresente plano, arquivos afetados e riscos.
- Não exponha segredos nem use service-role keys no cliente.
- Toda mudança de schema precisa de migration revisável.
- Toda operação sensível deve validar identidade e autorização no servidor.
- Adicione testes para regras de negócio.
- Execute verificações disponíveis e informe exatamente o resultado.
- Não faça deploy, operações destrutivas ou alterações em produção sem autorização.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
