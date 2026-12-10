# Checkpoint: tags de habilidades

**Atualizado em:** 2026-12-09
**Para quem é:** a pessoa (ou o Claude dela) que **tem acesso ao Supabase** do projeto `nova-dev` e vai continuar este trabalho. Leia este arquivo inteiro antes de mexer em qualquer coisa.
**Documento de referência:** `docs/specs/skills-tags.md` (spec aprovada), `docs/adr/0008-profile-skills.md`, decisões D-73 a D-82 em `docs/product/DECISIONS.md`.

## 0. Retomar em outro computador (ou com outro Claude)
**Onde está tudo:** branch `feat/skills-tags` e **pull request #3** (https://github.com/TryMySeMfQ/nova/pull/3), aberto contra a `main`. Último commit na hora de escrever: `67d6ff1` (mais o commit deste checkpoint). Nada ficou só no computador anterior. **Não faça merge** antes das tarefas das seções 3, 4 e 5e.

**Preparar o computador novo**
1. Instalar Git, Node.js 24 (o CI usa 24; funcionou com a 26 no desenvolvimento) e o GitHub CLI (`gh auth login`). No Windows, ver `docs/SETUP-WINDOWS.md`.
2. `git clone https://github.com/TryMySeMfQ/nova.git`, depois `git checkout feat/skills-tags` e `npm install` (instala também os hooks do Husky; **não** use `--no-verify`).
3. Criar `.env.local` a partir de `.env.example` (`Copy-Item .env.example .env.local`). **Ele não vai para o Git e não foi transferido**: peça as chaves a quem administra o Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). Só essas três são necessárias para o E2E e os testes de RLS. As chaves de IA são opcionais para este trabalho.
4. Conferir que está tudo certo: `npm run lint`, `npm run typecheck` e `npx vitest run` (devem dar 624 testes passando). O build é `npm run build`.
5. Para aplicar a migration é preciso ter **login no Supabase e a senha do banco** (Project Settings > Database). Se este computador não tem esse acesso, a pessoa que tem deve executar a seção 3.

**O que o Claude precisa saber (não está na conversa antiga)**
- Preferências de trabalho da pessoa: conversa em português do Brasil; **explicar e pedir aprovação antes de ações que saem da máquina** (push, pull request, aplicar migration); a pessoa costuma responder "pode seguir" por etapa. Commits e código em inglês, interface e docs em português.
- Respeite o `CLAUDE.md`: explicar o que entendeu e listar os arquivos antes de editar; não editar migration já aplicada (a `20261210100000_profile_skills.sql` **ainda pode** ser editada, pois nunca foi aplicada; depois de aplicada, só com nova migration); não afirmar que testes passaram sem rodá-los.
- Decisões já tomadas: D-73 a D-82 em `docs/product/DECISIONS.md`. Não reabrir sem pedir.
- Roteiro sugerido: ler `CLAUDE.md`, `AGENTS.md` e este arquivo; conferir o estado do PR #3; seguir a seção 3 (aplicar a migration), depois 4 (testes de RLS), 5b a 5e (conferência manual e E2E) e a revisão final.

## 1. Em uma frase
As tags são as habilidades do catálogo `skills`, escolhidas por cada desenvolvedor no perfil, usadas para filtrar desenvolvedores e para a liderança de uma equipe encontrar e convidar quem tem a tecnologia necessária.

## 2. Onde estamos

| Passo | O que é | Situação |
|---|---|---|
| 0 | Spec, ADR e decisões | **Feito** (D-73 a D-82 aprovadas) |
| 1 | Banco: migration e testes locais | **Feito e testado localmente** (PGlite): 31 testes novos, 550 na suíte toda |
| 1b | **Aplicar a migration ao `nova-dev`** | **PENDENTE: precisa de login e senha do banco** (seção 3) |
| 1c | **Testes de RLS remotos** | **PENDENTE: só dá para escrever e rodar depois de 1b** (seção 4) |
| 2 | Seletor de tags no perfil e tags no perfil público | **Feito e testado localmente** (28 testes unitários; lint, typecheck e build passam). **Falta validar contra o banco real** (E2E e teste manual no navegador), que depende da migration aplicada (1b) |
| 3 | Listagem `/desenvolvedores` com filtro (só logados) | **Feito e testado localmente** (24 testes unitários novos; lint, typecheck e build passam). **Falta validar contra o banco real** (seção 5c) |
| 4 | Busca por tags e convite na tela da equipe | **Feito e testado localmente** (22 testes unitários novos; lint, typecheck e build passam). A migration mudou: `invite_to_team_by_profile` agora retorna boolean (ainda não aplicada, então foi editada no próprio arquivo). **Falta validar contra o banco real** (seção 5d) |
| 5 | Testes E2E, `npm run check`, revisão final e documentação | **E2E escritos, NUNCA executados** (`tests/e2e/skills-tags-flow.spec.ts`, 7 testes). Sem Supabase eles são pulados; passam por lint, typecheck e `--list`. Falta executar contra o banco real (seção 5e), corrigir o que a primeira execução revelar e fazer a revisão final |

## 3. Tarefa pendente 1: aplicar a migration (precisa de acesso ao Supabase)

Arquivo: `supabase/migrations/20261210100000_profile_skills.sql`. Ele cria a tabela `profile_skills` e quatro funções (`set_profile_skills`, `search_developers`, `search_developers_for_team`, `invite_to_team_by_profile`). **Não altera nenhuma tabela existente.**

**Antes de aplicar**
1. Confirme que a migration está no seu repositório (veja a seção 7: o trabalho pode ainda não ter sido enviado ao GitHub).
2. Rode `npx vitest run tests/db/profile-skills.db.test.ts`: devem passar 31 testes.
3. Releia a migration. Enquanto **não** estiver aplicada, ela pode ser corrigida no próprio arquivo. **Depois de aplicada, nunca edite: crie uma nova migration** (regra do `CLAUDE.md`).

**Aplicar** (o script é interativo e pede login e senha; o Claude não deve tentar contornar isso):
```powershell
powershell -ExecutionPolicy Bypass -File scripts/apply-migrations.ps1
```
Ele faz `supabase login`, pede a senha do banco (Project Settings > Database), faz `link` com o projeto `wpcfntjzihsnhcgzaowq`, mostra com `db push --dry-run` o que será aplicado e pergunta antes de aplicar. **Confira que só aparece `20261210100000_profile_skills.sql`.** Se aparecer outra, pare e investigue antes de responder "s".

Observação do histórico do projeto: a conexão direta ao banco é só IPv6. Em redes sem IPv6, use o pooler (porta 6543) com `--db-url`.

**Depois de aplicar, verifique**
- `npx supabase db push --dry-run` deve dizer que não há nada pendente.
- No painel do Supabase (Table Editor), a tabela `profile_skills` existe com RLS ativada.

## 4. Tarefa pendente 2: testes de RLS remotos

Criar `tests/rls/profile-skills.rls.test.ts`, no mesmo estilo de `tests/rls/gamification.rls.test.ts` (usuários descartáveis, criados e apagados pelo próprio teste, usando `.env.local`). Rodar com `npm run test:rls`. Não rode contra produção.

Casos que precisam existir (os mesmos já cobertos localmente, agora com os privilégios **reais** do projeto):
- Visitante (anon) lê tags de perfil público, **não** lê de perfil privado e **não** executa `search_developers`, `search_developers_for_team`, `set_profile_skills` nem `invite_to_team_by_profile`.
- Nenhum papel da API (anon, desenvolvedor, contratante) consegue `insert`, `update` ou `delete` direto em `profile_skills`.
- Desenvolvedor chama `set_profile_skills` com sucesso; 16 tags são recusadas; id repetido ou inexistente é recusado; contratante é recusado.
- Perfil privado não aparece em `search_developers` (nem para quem é colega de equipe).
- A liderança acha alguém por tag com `search_developers_for_team` e convida com `invite_to_team_by_profile`; quem não é liderança é recusado.
- Limpeza: todos os usuários de teste são apagados no `afterAll`.

**Se algum teste remoto falhar e o local passou:** a diferença está nos privilégios ou na configuração real do Supabase. Não "ajuste o teste para passar": ache a causa. Se a correção exigir mudar a migration já aplicada, crie uma **nova** migration.

## 5. Depois de aplicar e testar: atualizar a documentação
Troque "ainda não aplicada" por "aplicada ao `nova-dev` em AAAA-MM-DD" e registre quantos testes de RLS passam, em:
- `docs/specs/skills-tags.md` (linha de status no topo);
- `docs/adr/0008-profile-skills.md` (linha de status);
- `docs/CHANGELOG.md` (nova entrada);
- `docs/architecture/DATABASE.md` (linha de `skills`, `profile_skills`);
- `README.md` (tabela "Estado do projeto" e contagem de migrations: hoje diz 13 de 13; passa a ser 14).
Depois marque a tarefa 1b e 1c como feitas na tabela da seção 2 deste arquivo.

## 5b. Validar o Passo 2 depois de aplicar a migration
Com a migration aplicada, rode `npm run dev` e confira no navegador (conta de desenvolvedor, com `.env.local` preenchido):
- `/perfil` mostra a seção "Habilidades" agrupada por categoria; marcar, buscar, salvar e recarregar mantém as tags.
- Não dá para marcar a 16ª tag; o contador e a mensagem de limite aparecem.
- `/desenvolvedores/[id]` (em janela anônima, com o perfil público) mostra as tags; com o perfil privado, continua "Página não encontrada".
- Conta de contratante não vê a seção em `/perfil`.
- Se a leitura das tags falhar, `/perfil` mostra um aviso **em vez do seletor** (de propósito: salvar a partir de uma seleção vazia apagaria as tags reais).
Falta também o teste E2E com axe (Passo 5).

## 5c. Validar o Passo 3 depois de aplicar a migration
Com ao menos 3 contas de desenvolvedor (uma com perfil privado) e uma de contratante:
- Sem login, `/desenvolvedores` redireciona para `/entrar` e, depois de entrar, volta para a mesma busca (D-78).
- Logado, a lista mostra só perfis **públicos** de desenvolvedores, mais recentes primeiro; o perfil privado e o contratante nunca aparecem.
- Marcar uma tag mostra só quem tem a tag; marcar duas mostra só quem tem **as duas** (D-77). A URL fica `?tag=react&tag=nodejs` e pode ser compartilhada.
- Uma tag inexistente na URL (`?tag=xyz`) é ignorada com aviso; mais de 5 tags usa as 5 primeiras com aviso; `?page=999` volta para a página 1.
- Estado vazio ("Ninguém tem todas essas habilidades") e botão "Limpar filtros".
- Se a função `search_developers` não existir (migration não aplicada), a página mostra um aviso de erro, nunca uma lista vazia.
- Menu: "Desenvolvedores" aparece só para quem está logado.
Falta também o E2E com axe (Passo 5), que cobre teclado e leitor de tela.

## 5d. Validar o Passo 4 depois de aplicar a migration
Com uma equipe (líder + um integrante), pelo menos 3 desenvolvedores com tags (um com perfil privado) e um contratante:
- Em `/equipes/[id]` como **líder**, aparece "Buscar por habilidade". Como **integrante que não lidera**, a seção **não** aparece.
- Sem tag escolhida, a tela pede para escolher; com tag, lista só perfis públicos que têm **todas** as tags. O perfil privado nunca aparece, nem sendo colega da equipe.
- "Convidar para a equipe" cria o convite (aparece em "Convites pendentes", 7 dias); a pessoa convidada aceita em `/equipes`. Depois, o resultado mostra "Já é integrante da equipe." ou "Convite pendente.".
- Com 10 entre integrantes e convites pendentes, os botões somem e a tela explica; cancelar um convite libera.
- O convite por e-mail continua funcionando.
- Se `search_developers_for_team` não existir (migration não aplicada), a tela mostra aviso de erro, nunca lista vazia.
Falta também o E2E com axe (Passo 5).

## 5e. Rodar o E2E (depois de aplicar a migration)
`tests/e2e/skills-tags-flow.spec.ts` cobre, em desktop e contra o banco real: escolher tags no perfil e vê-las no perfil público (com axe); bloqueio da 16ª tag; contratante sem a seção; listagem só para logados; filtro "todas as tags" escondendo perfil privado, tag desconhecida e página fora do intervalo; busca e convite pela liderança; aceite do convite; e membro comum e contratante sem a busca.
```powershell
npx playwright test tests/e2e/skills-tags-flow.spec.ts --project=chromium
```
Precisa de `.env.local` com as chaves do Supabase. **Este arquivo foi escrito sem nunca ter sido executado**: é provável que a primeira execução revele seletores a ajustar (por exemplo, nomes acessíveis dos checkboxes ou a abertura das categorias `<details>`). Quando isso acontecer, corrija o teste **ou** o código conforme o caso, sem enfraquecer as verificações de privacidade (perfil privado nunca aparece, só a liderança busca, 16ª tag bloqueada).

**Falha que já existia, corrigida nesta branch:** `tests/e2e/public-site.spec.ts` › "a malformed developer id shows the not-found page" falhava quando **não há** `.env.local` (a página do perfil chamava `getViewer()` antes de validar o id, e isso lança erro sem as variáveis do Supabase; confirmado com a página original da `main`). Agora `src/app/desenvolvedores/[id]/page.tsx` valida o id antes de tocar na sessão ou no banco. O E2E completo sem Supabase fica em 33 passando, 75 pulados e 0 falhas.

## 6. O que dá para fazer sem acesso ao banco
Os Passos 2 a 4 (telas) podem ser desenvolvidos e testados localmente (testes unitários, de componentes e de banco com PGlite) sem a migration aplicada. O que **não** dá para validar sem ela:
- o E2E (Playwright) e o `npm run test:rls`, que rodam contra o banco remoto;
- o teste manual no navegador contra `nova-dev`.
Por isso: **não declare os Passos 2 a 5 concluídos antes de aplicar a migration e rodar `npm run check` e `npm run e2e`.**

## 7. Estado do código ao escrever este checkpoint
- Branch: `main`. O trabalho listado abaixo estava **só na máquina de quem o criou, sem commit e sem push** quando este arquivo foi escrito. Se o seu clone não tem `supabase/migrations/20261210100000_profile_skills.sql`, o trabalho ainda não foi compartilhado: peça a quem criou que faça commit e push (de preferência em uma branch, por exemplo `feat/skills-tags`).
- Branch com o trabalho: `feat/skills-tags` (já enviada ao GitHub).
- Passo 1 (banco): `supabase/migrations/20261210100000_profile_skills.sql`, `tests/db/profile-skills.db.test.ts`, spec, ADR e decisões.
- Passo 2 (perfil): `src/features/skills/` (`constants.ts`, `schemas.ts`, `actions.ts`, `server/queries.ts`, `components/skill-picker.tsx`, `components/skill-tags.tsx`); editados `src/app/perfil/page.tsx`, `src/app/desenvolvedores/[id]/page.tsx` e `src/features/projects/errors.ts`; testes `tests/unit/skills-*.test.*`.
- Passo 3 (listagem): `src/app/desenvolvedores/page.tsx` (novo); `src/features/skills/filter.ts`, `server/search.ts`, `components/developer-card.tsx`, `components/developer-filter.tsx` (novos); link no menu em `src/components/layout/auth-nav.tsx`; testes `tests/unit/skills-filter.test.ts`, `skills-search.test.ts`, `skills-directory-ui.test.tsx`.
- Passo 4 (equipe): `src/features/teams/components/team-candidates.tsx` (novo); editados `src/features/teams/actions.ts` (`inviteToTeamByProfileAction`), `src/app/equipes/[id]/page.tsx`, `src/features/skills/filter.ts` (`searchHref`), `server/search.ts` (`searchDevelopersForTeam`), `components/developer-filter.tsx` e `developer-card.tsx`; testes `tests/unit/teams-invite-by-profile.test.ts`, `team-candidates.test.tsx` e ampliados `skills-filter`/`skills-search`.
- Passo 5 (E2E): `tests/e2e/skills-tags-flow.spec.ts` (novo, nunca executado).
- Documentos editados: `docs/product/DECISIONS.md`, `docs/architecture/DATABASE.md`, `docs/requirements/BUSINESS-RULES.md`, `docs/CHANGELOG.md`.

## 8. Regras e riscos para quem continua
- **Não** aplique migrations sem conferir o `--dry-run`, não use `--no-verify` nos commits, não faça deploy nem apague dados sem autorização explícita (`CLAUDE.md`).
- **Risco aceito (D-78):** a listagem só para logados vale na interface. No banco, `profiles` e `profile_skills` já são legíveis por visitantes pela API (D-06). Não tente "consertar" isso nos Passos 2 a 4: exigiria mudar a D-06.
- **Armadilha conhecida:** funções `SECURITY INVOKER` não podem chamar `require_role` (só as `SECURITY DEFINER`). Já causou um erro nesta migration.
- **Armadilha conhecida:** perfis de desenvolvedor nascem **públicos** (D-06). Em testes, para ter um perfil privado, defina `is_public = false` explicitamente.
- **Não** altere a regra de "perfil completo" da gamificação (D-70/D-81); mudá-la estornaria XP de quem já tem.
- Interface em português do Brasil; código, arquivos e commits em inglês.
- Antes de editar, explique o que entendeu e liste os arquivos (`CLAUDE.md`, diretriz 1).

## 9. Prompt sugerido para o Claude de quem tem acesso
> Leia `CLAUDE.md`, `AGENTS.md` e `docs/CHECKPOINT-skills-tags.md`. Confirme que a migration `20261210100000_profile_skills.sql` existe no repositório, rode `npx vitest run tests/db/profile-skills.db.test.ts` e me guie na seção 3 (aplicar a migration; eu rodo o script interativo). Depois escreva e rode os testes de RLS da seção 4, atualize a documentação da seção 5 e só então siga para o Passo 2 da spec `docs/specs/skills-tags.md`.
