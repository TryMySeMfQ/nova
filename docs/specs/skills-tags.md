# Especificação: tags de habilidades (perfil, filtro e montagem de equipe)

**Status:** **aprovada em 2026-12-09 (D-73 a D-82).** Passo 1 (banco) implementado em `supabase/migrations/20261209100000_profile_skills.sql` e testado localmente (PGlite); **migration ainda não aplicada ao banco remoto** e **testes de RLS remotos ainda não escritos**. Passo 2 (seletor no `/perfil` e tags no perfil público) implementado e testado localmente, **ainda não validado contra o banco real**. Passo 3 (listagem `/desenvolvedores` com filtro) implementado e testado localmente, também **sem validação contra o banco real**. Passo 4 (busca por tags e convite na tela da equipe) implementado e testado localmente, também **sem validação contra o banco real**. Roteiro E2E escrito (`tests/e2e/skills-tags-flow.spec.ts`), **nunca executado**. **Quem continuar deve ler primeiro `docs/CHECKPOINT-skills-tags.md`** (o que falta e o que exige acesso ao Supabase).
Referências: `docs/product/DECISIONS.md` (D-06, D-34, D-44, D-45, D-64, D-70, D-73 a D-75), `docs/specs/teams-moderation-chat.md`, `docs/specs/identity.md`, `docs/architecture/AUTHORIZATION.md`, `docs/adr/0008-profile-skills.md`.

## 1. Objetivo
Permitir que cada desenvolvedor mostre em quais tecnologias trabalha, por meio de **tags**, e que essas tags sirvam para:
1. identificar as habilidades de cada pessoa no perfil;
2. filtrar desenvolvedores;
3. facilitar a montagem de equipes, encontrando quem tem a tecnologia necessária para um projeto específico.

## 2. O que é uma tag
Uma tag **é uma habilidade do catálogo `skills`** (D-64, migration `20261204100000_skills_catalog.sql`), curado pela equipe da Nova. Não existe um segundo vocabulário: o assistente de IA e as tags usam a mesma lista.

- Não há tags livres (D-73). Quem quer uma tecnologia que não está no catálogo precisa pedir à equipe, que a inclui por migration.
- Não há nível de proficiência (D-74). A tag diz apenas "trabalho com isto"; a Nova não verifica nem classifica competências (PRD, fora do MVP).
- Só contas `developer` têm tags (D-02). Contratantes não.

## 3. Escopo
**Inclui:** tags no perfil do desenvolvedor; exibição no perfil público; listagem pública de desenvolvedores com filtro por tags; busca por tags na tela da equipe para convidar integrantes.
**Fica de fora (D-75):**
- Tags em projetos (`project_skills`) e sugestão automática de desenvolvedores para um projeto. A D-34 continua valendo: projetos seguem sem habilidades exigidas.
- Nível de proficiência, endossos, verificação de competências.
- Tags livres e administração do catálogo por tela (continua por migration).
- Busca por texto livre no nome ou na bio.
- Notificações (convite continua sem aviso, D-54).

## 4. Histórias e critérios de aceite

**H1. Como desenvolvedor, quero escolher as tags do meu perfil.**
- Dado que estou logado como `developer`, quando abro `/perfil`, então vejo as habilidades do catálogo agrupadas por categoria, com busca por nome, e as que já tenho marcadas.
- Quando salvo, então o conjunto de tags do meu perfil passa a ser exatamente o que marquei (adicionar e remover na mesma ação).
- Dado que marco mais tags que o limite (seção 8, item 1), então o servidor recusa com mensagem clara ao lado do campo, e o banco também recusa se a chamada vier direto pela API.
- Dado que envio um id de habilidade que não existe, ou repetido, então a operação é recusada e nada muda.
- Dado um `client`, então a seção de tags não aparece e o banco recusa a escrita.
- O servidor usa a identidade da sessão e ignora qualquer `profile_id` enviado pelo formulário.

**H2. Como visitante ou usuário, quero ver as tags no perfil público.**
- Dado um perfil público de desenvolvedor com tags, então a página mostra as tags (nome da habilidade, agrupadas ou em lista).
- Dado um perfil privado, de `client` ou inexistente, então continua "Página não encontrada" e as tags não vazam por nenhuma outra rota.
- Dado um desenvolvedor sem tags, então a seção não aparece (ou mostra estado vazio discreto).

**H3. Como pessoa interessada, quero filtrar desenvolvedores por tags.**
- Dado `/desenvolvedores`, então vejo a lista paginada de perfis públicos de desenvolvedores, com nome, trecho da bio e tags.
- Dado que seleciono uma ou mais tags, então a lista mostra só quem tem as tags escolhidas (regra de combinação: seção 8, item 2), e o filtro fica na URL, para poder ser compartilhado.
- Dado um filtro sem resultado, então vejo estado vazio com opção de limpar o filtro.
- Dado um slug de tag inexistente na URL, então ele é ignorado com aviso, sem erro.
- Perfis privados e de `client` nunca aparecem, nem pelo filtro nem pela contagem de resultados.
- A página tem `noindex`, como as demais páginas de perfil (D-06 / identidade).

**H4. Como liderança de equipe, quero achar quem tem determinada tecnologia e convidar.**
- Dado que sou liderança de uma equipe, quando abro a tela da equipe, então posso buscar desenvolvedores por tags (mesma busca e mesmo filtro da H3).
- Cada resultado mostra um botão "Convidar" quando a pessoa ainda não está na equipe e não tem convite pendente vigente; caso contrário mostra o estado ("Já é integrante", "Convite pendente").
- Quando convido, então é criado o mesmo convite de hoje (`pending`, validade de 7 dias, D-44/D-45), sem precisar saber o e-mail.
- O 11º integrante continua recusado no convite e na aceitação (D-44).
- Quem não é liderança não vê o botão e o banco recusa a chamada.
- O convite por e-mail continua existindo, com a mesma resposta uniforme (D-45).

**H5. Como mantenedor, quero que o catálogo e as tags permaneçam consistentes.**
- Dado que uma habilidade é removida do catálogo, então as tags correspondentes somem dos perfis (remoção em cascata) sem erro nas telas.
- Dado que um desenvolvedor é excluído, então suas tags são excluídas junto.

## 5. Modelo de dados e RLS (proposta)
Migration nova, nome previsto `supabase/migrations/2026121XXXXXXX_profile_skills.sql`. Nenhuma migration existente é editada.

### Tabela `profile_skills`
| Coluna | Tipo | Observação |
|---|---|---|
| `profile_id` | `uuid` | FK `profiles(id)`, `on delete cascade` |
| `skill_id` | `uuid` | FK `skills(id)`, `on delete cascade` |
| `created_at` | `timestamptz` | padrão `now()` |

- Chave primária `(profile_id, skill_id)`: impede duplicata por construção.
- Índice em `(skill_id, profile_id)` para o filtro por tag.
- RLS ligada; privilégios padrão revogados antes de conceder só o necessário (padrão do projeto).

| Operação | Quem | Regra |
|---|---|---|
| SELECT | visitante e usuário | só linhas de perfil com `role = 'developer' and is_public` |
| SELECT | dono | sempre as próprias linhas (mesmo com perfil privado) |
| INSERT / UPDATE / DELETE | **ninguém pela API** | escrita só por função |

### Funções
**Implementado** em `supabase/migrations/20261209100000_profile_skills.sql`: `set_profile_skills`, `search_developers`, `search_developers_for_team` (`SECURITY INVOKER`; a checagem de liderança recusa também contratantes e visitantes, com o mesmo erro `team_not_found`) e `invite_to_team_by_profile`. Sem nova dependência.

- `set_profile_skills(p_skill_ids uuid[])`, `SECURITY DEFINER`, `search_path` fixo, executável só por `authenticated`. Deriva o dono de `auth.uid()`; exige papel `developer`; valida ids distintos e existentes e o limite; troca o conjunto de tags numa única transação. Mensagens de erro sem detalhes internos.
- `invite_to_team_by_profile(p_team_id uuid, p_profile_id uuid) returns boolean`, mesmo padrão de `invite_to_team`: exige liderança, limite de integrantes, alvo `developer` com perfil público, não integrante, sem convite pendente vigente; reusa a lógica de convite vencido. Retorna `true` quando há convite pendente para o alvo (criado agora ou já existente) e `false` quando o alvo não é elegível, **sem dizer o motivo** (não revela nada além do que a busca já mostrou, D-45). Retorna booleano para a tela não afirmar "convite enviado" quando ninguém foi convidado.

**Tela da equipe (Passo 4):** na página `/equipes/[id]`, só para a liderança, a seção "Buscar por habilidade" (âncora `#buscar`) usa o mesmo filtro da listagem (GET, `?tag=`, todas as tags, 5 no máximo, 24 por página). **Sem tag escolhida não há busca**: a tela pede para escolher uma habilidade e aponta para a lista de desenvolvedores (busca direcionada, não uma segunda listagem). Cada resultado mostra "Convidar para a equipe" só se `available`; senão "Convite pendente." ou "Já é integrante da equipe."; com a equipe cheia (integrantes + convites pendentes = 10) não há botões e a tela explica. O convite por e-mail continua como estava.
- A busca por tags é uma consulta (ou função `SECURITY INVOKER`) que respeita a RLS acima, paginada (24 por página) e com no máximo 5 tags por filtro, para limitar custo.

### Como desfazer (rollback)
Em ambiente de desenvolvimento, sem dados reais:
```sql
drop function if exists public.invite_to_team_by_profile(uuid, uuid);
drop function if exists public.set_profile_skills(uuid[]);
drop table if exists public.profile_skills;
```
Com dados reais, desfazer exige **nova migration** e decisão sobre os dados.

## 6. Segurança e privacidade
- Privacidade de perfil (D-06) é a barreira: tag de perfil privado nunca é lida por terceiros, nem por filtro, contagem ou busca de equipe. Testar com visitante, outro usuário, dono, liderança e moderador.
- A busca de equipe só lista o que já é público; **não expõe e-mail** nem cria enumeração de contas (D-45). O convite por e-mail mantém a resposta uniforme.
- Escrita só por função com `auth.uid()`; o cliente não escolhe `profile_id`.
- Validação com Zod no servidor (lista de ids, tamanho, formato de UUID, slugs do filtro).
- Limites no filtro (máx. 5 tags, página de 24) e `noindex`, para evitar raspagem barata e custo alto de consulta. Sem rate limit próprio, como no restante do beta (lacuna já registrada na identidade).
- Tags são dado informado pela própria pessoa e **não verificado**: a interface não deve sugerir que a Nova atesta competência. Texto na tela deve dizer "habilidades informadas pela pessoa".
- **Limite da D-78 (listagem só para logados):** no banco, a função `search_developers` só é executável por usuários logados, mas a tabela `profiles` já permite que visitantes leiam todos os perfis públicos (D-06, migration de identidade), e `profile_skills` precisa ser legível por visitantes para o perfil público mostrar as tags. Ou seja, um visitante que chame a API do Supabase direto consegue listar perfis públicos com suas tags. A D-78 vale para a **interface** (a página exige login); impedir a raspagem pela API exigiria mudar a D-06, o que fica fora deste escopo. Registrado como risco aceito.
- A busca filtra `is_public` de forma explícita: as policies de equipe e convite deixam colegas e convidados lerem perfis privados, e eles não podem aparecer na busca (coberto por teste).
- Perfil privado também desaparece do resultado de busca de equipe; a liderança que já convidou alguém continua vendo o convidado pelas regras atuais da equipe.

## 7. Arquivos que serão alterados ou criados (previsão, para revisão)
- Banco: nova migration `profile_skills`.
- `src/features/skills/` (novo): schemas Zod, queries, actions, componentes do seletor e do filtro.
- `src/features/identity/components/profile-form.tsx` e `actions.ts`: seção de tags.
- `src/app/desenvolvedores/page.tsx` (novo) e `src/app/desenvolvedores/[id]/page.tsx`: listagem e exibição das tags.
- `src/features/teams/` (`actions.ts`, `server/queries.ts`, `components/team-forms.tsx`) e `src/app/equipes/[id]/page.tsx`: busca por tags e convite por perfil.
- Testes: banco (PGlite), unitários, RLS remoto e E2E com axe.
- Docs: este arquivo, ADR 0008, `DECISIONS.md`, `DATABASE.md`, `BUSINESS-RULES.md`, `AUTHORIZATION.md`, `CHANGELOG.md` e `README.md` quando a implementação existir.

## 8. Pontos aprovados (2026-12-09)
Todas as recomendações foram aceitas.

| # | Questão | Decisão |
|---|---|---|
| 1 | Limite de tags por perfil | **15** (D-76). |
| 2 | Filtro com várias tags | **E**: exige todas (D-77). |
| 3 | Listagem `/desenvolvedores` | **Só usuários logados** (D-78). Ver limite técnico na seção 6. |
| 4 | Quem usa a busca por tags na equipe | **Só a liderança** (D-79). |
| 5 | Ordem dos resultados | **Entrada mais recente primeiro**, sem ranking por XP (D-80). |
| 6 | "Perfil completo" da gamificação (D-70) | **Não muda** (D-81). |
| 7 | Novas habilidades no catálogo | **Por migration** (D-82). |

## 9. Riscos e lacunas
- Catálogo pequeno (cerca de 45 itens): pode frustrar quem usa uma tecnologia ausente. Mitigação: processo claro para pedir inclusão e migrations pequenas.
- Tags não verificadas: um perfil pode marcar tecnologia que não domina. A avaliação por contratações concluídas (D-57 a D-60) continua sendo o sinal de reputação.
- Cascata do catálogo: remover habilidade apaga tags de várias pessoas; a decisão de remover exige cuidado e deve ser rara.
- A listagem nova é uma superfície de privacidade nova: depende de testes de RLS rigorosos.
- Convite sem e-mail facilita convite em massa por liderança; o limite de 10 integrantes e a validade de 7 dias continuam, mas não há limite de convites por tempo (lacuna do beta, a avaliar).

## 10. Como validar (quando implementado)
- Automático: `npm run check`, `npm run e2e` (com axe) e `npm run test:rls` depois de aplicar a migration.
- Casos obrigatórios de banco/RLS: visitante, outro usuário, dono, liderança, não liderança, contratante, perfil privado, limite de tags, duplicata, habilidade inexistente, cascata do catálogo, convite por perfil (público, privado, já integrante, convite pendente, equipe cheia).
- Manual: marcar e remover tags, abrir o perfil público em janela anônima, filtrar com 1 e várias tags, convidar por busca e aceitar com a outra conta, leitor de tela e teclado no seletor e no filtro.
