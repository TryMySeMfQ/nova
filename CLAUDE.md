# NOVA — Contexto para Claude Code

Leia também `AGENTS.md` e os documentos relevantes em `docs/` antes de implementar qualquer tarefa.

Fontes: o PRD (`docs/product/PRD.md`) é a referência principal de produto. As decisões aprovadas estão em `docs/product/DECISIONS.md` e as questões ainda abertas em `docs/requirements/BUSINESS-RULES.md` (apêndice). Não implemente nada que dependa de questão em aberto.

## Produto
Nova é uma plataforma independente, inicialmente para o Brasil, que conecta jovens talentos de tecnologia a oportunidades, projetos e equipes. Slogan: "Seu talento merece uma oportunidade."

## Público
- Desenvolvedores iniciantes e experientes.
- Pessoas empreendedoras e empresas que precisam desenvolver produtos digitais.
- Cada conta tem somente um papel: `developer` ou `client` (D-02). Idade mínima: 18 anos (D-01).
- Equipes de desenvolvedores podem enviar propostas e ser contratadas (D-03, D-04).

## Stack pretendida
Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, Supabase/PostgreSQL, Zod, Vitest e Playwright.

Não assuma versões de pacotes. Use versões estáveis atuais compatíveis e registre as escolhas no projeto.

## Diretrizes
1. Antes de editar, explique o que entendeu e liste os arquivos que pretende alterar.
2. Consulte PRD, regras de negócio, arquitetura e especificação do módulo.
3. Se houver conflito ou requisito ambíguo, pare e pergunte; não invente comportamento.
4. Prefira mudanças pequenas, modulares e revisáveis.
5. Não adicione dependências sem justificar o motivo.
6. Não altere migrations já aplicadas; crie uma nova migration.
7. Nunca coloque secrets, tokens ou service-role keys no código do navegador.
8. Aplique autorização no servidor e RLS no banco quando aplicável.
9. Valide entradas no servidor com schemas.
10. Inclua estados de loading, vazio, erro e sucesso nas interfaces.
11. Escreva ou atualize testes relevantes.
12. Execute lint, typecheck, testes e build disponíveis antes de declarar conclusão.
13. Não afirme que testes passaram se não os executou.
14. Não faça deploy, não apague dados e não execute comandos destrutivos sem autorização explícita.

## Design Nova
- Direção C (D-83): tema claro como padrão, com dois registros. *Vitrine* (home, páginas públicas): bordas de tinta, sombra dura, destaque limão. *Trabalho* (chat, propostas, moderação, perfil): calmo, sem sombra dura. Tema escuro fica como trabalho futuro.
- Navy/tinta `#101326`, roxo `#7657F6`, azul `#3995FF`, verde `#32C98A`, limão `#C6F432` (destaque), branco gelo `#F4F5FA`, cinza `#9298AD`. Tokens em `src/app/globals.css`; contraste coberto por `tests/unit/design-tokens.test.ts`.
- Visual jovem, profissional, acessível e não genérico.
- Responsivo e acessível por teclado.
- Não inventar logotipo final; nome e identidade ainda precisam de validação.

## Idioma
- Interface e conteúdo: português brasileiro.
- Código, nomes de arquivos, variáveis, funções e commits: inglês.
- Documentação: português brasileiro, mantendo termos técnicos quando fizer sentido.
