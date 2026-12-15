# Changelog

## 2026-12-15 — Moderação: status intermediários de denúncia e casos urgentes (issue #16, D-111)
- Migration `20261223100000_report_triage.sql` (**não aplicada**): coluna `reports.triage` (`in_review`, `awaiting_info`, `forwarded`; vazio = "Pendente") e função `set_report_triage` (staff com 2FA; só enquanto a denúncia está aberta; mudança auditada com origem e destino; repetir o mesmo valor não grava nem audita). **D-51 não foi reaberta:** o `status` continua `open` → `resolved`/`dismissed`, então uma denúncia aberta por denunciante e alvo, o limite de 20, a leitura do chat pela moderação (D-53) e a notificação ao denunciante seguem como antes. Nada é enviado ao denunciante e não há prazo (sem SLA).
- **Urgente não é guardado:** o app deriva do motivo (hoje "Golpe ou fraude", constante `URGENT_REASONS`) e só para denúncia aberta.
- App: `/moderacao/denuncias` lista as urgentes primeiro e depois da mais antiga, com status e etiqueta "Urgente" (texto, não só cor); `/moderacao/denuncias/[id]` ganha "Situação da análise" (a atual marcada e as outras como botões); o dashboard `/moderacao` ganha "Denúncias abertas por situação" (urgentes, em análise, aguardando, encaminhadas) e usa a mesma etiqueta nas denúncias recentes.
- Limite conhecido: o denunciante pode ler a própria linha em `reports` pela API, inclusive `triage` (a tela não mostra). É uma etiqueta interna, sem dado sensível, mas fica registrado.
- Testes: `tests/db/report-triage.db.test.ts` (14 casos: trocas, auditoria, quem pode, escrita direta, valores inválidos, denúncia já decidida, D-51/D-53 e notificação inalterados) e `tests/unit/report-triage.test.tsx` (15 casos: urgência, ordem da fila, rótulos, etiquetas, controles e action). D-111 ainda precisa de confirmação do responsável do produto.

## 2026-12-15 — Filtros de Explorar projetos: implementação (issue #20, D-108)
- Migration `20261220100000_project_filters.sql`: projeto ganha `deadline` e `difficulty` (colunas opcionais), e tabela `project_skills` (igual padrão de `profile_skills`, máx. 10 tags, RLS espelha a visibilidade de `projects`). Nova função `search_published_projects` reúne todos os filtros (texto, remuneração, tecnologia — todas as tags precisam bater —, nível, prazo, só favoritos) com paginação e contagem total, no mesmo molde de `search_developers_filtered`/`search_public_teams`. `favorites` ganha `kind='project'` (developer favorita; função `set_favorite` e `list_my_favorites` atualizadas).
- `create_project`/`update_project` recriadas com os dois campos novos: **achado durante os testes** que um simples `create or replace function` com parâmetros adicionados (mesmo com default) cria uma sobrecarga ambígua em vez de substituir a função — a correção foi `drop function` explícito seguido de `create function` com os grants refeitos. `update_project` também precisou reincorporar o check `project_has_contract` (D-42) que uma migration posterior havia adicionado à versão anterior da função — perdido ao recriar do zero a partir da versão original.
- `/projetos`: filtro por tecnologia (reaproveita `DeveloperFilter`, já usado em `/desenvolvedores` e `/equipes/explorar`), nível desejado, prazo e "só favoritos" (só aparece para quem está logado como developer). Cartão de projeto mostra as tags e, quando logado como developer, o botão de favoritar.
- `/meus-projetos/[id]/editar` ganha o campo de tecnologias do projeto via `SkillPicker` (generalizado com um prop `max`, antes fixo em 15 para o perfil) chamando a nova action `setProjectSkillsAction`; `/projetos/[id]` e `/meus-projetos/[id]` mostram prazo, nível e tags quando preenchidos.
- `/favoritos` deixa de ser só para empresas (`requireClient` → `requireViewer`): agora também lista projetos favoritados por developers.
- Verificado: `npm run lint`, `npm run typecheck`, `npm run test` (973 testes, incluindo um novo arquivo `tests/db/project-filters.db.test.ts`) e `npm run build` passam.
- Migration **não aplicada** ao `nova-dev` (convenção do projeto: fica para o responsável do produto aplicar).

## 2026-12-15 — Filtros de Explorar projetos: decisão (issue #20)
- Não é código. Decisão D-108: projeto ganha tags de tecnologia (catálogo `skills`, máx. 10), prazo e nível desejado (reaproveita os 4 níveis de D-89/D-74: iniciante/júnior/pleno/sênior), antecipando só esses três campos de D-92. Favoritar passa a aceitar projeto (developer favorita; empresa continua favoritando developer/equipe).
- A issue também listava filtro por "perguntas", sem decidir se era campo novo: resolvido como coberto pelos comentários já existentes em projeto (D-50), sem campo nem filtro próprio.
- "Dificuldade" da issue não tinha nenhum campo correspondente em D-92 nem em outro doc; perguntado ao responsável do produto antes de implementar (ao invés de inventar um vocabulário novo) — decidiu reaproveitar o nível de experiência já usado em D-74/D-89.

## 2026-12-15 — Estado real das migrations no `nova-dev` (verificado direto no banco)
- `rate_limits` e `profile_images` estavam marcadas como "não aplicada" no CHANGELOG, mas já estavam aplicadas (confirmado na lista de Migrations do painel).
- `staff_measures` e `tasks` **já estão aplicadas de verdade** no `nova-dev` (tabela, colunas e funções conferidas por consulta direta: `to_regclass`, `pg_proc`), mas **fora do histórico do CLI** — não aparecem em `supabase_migrations.schema_migrations` nem na lista de Migrations do painel, mesmo problema já visto em `profile_skills`. Tentar reaplicar `staff_measures.sql` deu `ERROR: 42710 type "staff_measure_type" already exists`, o que denunciou o estado real antes de qualquer `DROP`.
- **Pendência:** rodar, de uma máquina com acesso à rede do Supabase (`npx supabase` não alcança o projeto remoto desta sandbox):
  ```
  npx supabase migration repair --status applied 20261218100000
  npx supabase migration repair --status applied 20261219100000
  ```
- Conclusão prática: o quadro de tarefas **já funciona contra o `nova-dev` real**; a dúvida anterior (registrada na conversa) sobre "sem a migration aplicada, a seção não funciona de verdade" estava desatualizada.

## 2026-12-15 — Workspace da contratação: requisitos de entregas e arquivos (issue #21)
- Sem código. `docs/specs/workspace-entregas-arquivos.md`: requisitos (histórias de usuário, critérios de aceite, permissões) para "entregas" e "arquivos" do workspace de contratação, a parte de #21 que falta além de tarefas (já feito, D-106).
- Nada aprovado: Q33 a Q40 (`docs/requirements/BUSINESS-RULES.md`, apêndice) ficam em aberto — modelo de entrega (ligada a tarefa ou solta), tipos e tamanho de arquivo aceitos, versionamento de reenvio, quem envia/exclui arquivo avulso, fluxo de denúncia e cota. A ADR de Storage do workspace (equivalente ao ADR 0009 de imagem) vem depois de responder o que bloqueia o primeiro recorte.
- Doc drift corrigido: `novadev-areas.md` item 5 da seção 3 ainda citava `/contratacoes/[id]` como rota do quadro de tarefas; atualizado para `/contratacoes/[id]/tarefas` (rota moveu em `ad8fc2a`).

## 2026-12-15 — Workspace da contratação: rota própria para o quadro de tarefas
- O quadro de tarefas sai de dentro de `/contratacoes/[id]` e ganha rota própria, `/contratacoes/[id]/tarefas`, com `ContractWorkspaceNav` (`src/features/contracts/components/workspace-nav.tsx`): "Tarefas" é o único atalho ativo; "Chat", "Arquivos" e "Calendário" ficam com o mesmo selo "Em breve" já usado em `/equipes`, como pontos de entrada futuros do workspace (issue #12).
- `/contratacoes/[id]` passa a mostrar só um resumo do workspace (a navegação acima, com a contagem de tarefas abertas ao lado de "Tarefas"); o quadro completo mora só na rota nova.
- Motivo: página de resumo da contratação estava ficando longa ao misturar "ficha do contrato" com "ferramenta de trabalho diário"; a rota própria também abre espaço para chat/arquivos/calendário crescerem como abas do mesmo workspace, em vez de empilhar tudo numa seção só.
- Verificado no navegador (rota temporária com dados de exemplo, removida depois): o link de "Tarefas" no resumo leva à rota nova com a contagem certa; a navegação do workspace aparece em ambas as páginas.
- Suíte: 938 vitest, lint, typecheck e build passam.

## 2026-12-15 — Quadro de tarefas: visual à mão (exceção pontual a D-99)
- Decisão D-107: só esta tela usa um visual tipo Excalidraw (bordas sketchy, fonte manuscrita "Patrick Hand", arrastar e soltar), a pedido explícito do responsável do produto em conversa. Resto do app inalterado; não é uma nova direção de design.
- Dependências novas: `roughjs` (desenha o traço à mão em SVG) e `@dnd-kit/core`/`@dnd-kit/utilities` (arrastar e soltar). Justificativa: pedido explícito, sem equivalente leve já no projeto.
- `src/features/tasks/components/sketchy/`: `RoughBox` (retângulo à mão sized por `ResizeObserver`), `SketchyTaskForm`, `SketchyActionButton`, `SketchyTaskBoard` (substitui o `TaskBoard`/`TaskForm` "limpos" criados antes nesta mesma entrega, removidos por ficarem sem uso). Cartão arrastável por uma alça (`GripVertical`) com `@dnd-kit`; os botões "Mover para X" continuam, como caminho acessível por teclado (arrastar é só atalho por ponteiro, sem substituir o teclado).
- Verificado no navegador (rota temporária com dados de exemplo, removida depois): arrastar entre colunas persiste a mudança, os botões de mover funcionam, o formulário de edição abre com os campos preenchidos.
- Suíte: 938 vitest, lint, typecheck e build passam.

## 2026-12-15 — Workspace: quadro de tarefas (issue #12, fatia 1)
- Decisão D-106 aprovada: uma tarefa pertence a um contrato já ativo (individual ou de equipe), nunca tem contratação/candidatura própria. Quem gerencia o contrato — contratante, ou do lado do desenvolvedor o profissional individual ou a liderança da equipe, mesma regra de D-37/D-48 — cria a tarefa e atribui direto a um participante já contratado; o responsável (ou quem gerencia) move a tarefa pelo quadro, só quem gerencia edita ou exclui. Fecha o item 5 da seção 3 de `docs/specs/novadev-areas.md`.
- Migration `20261219100000_tasks.sql` (**não aplicada**): tipo `task_status` (`todo`/`doing`/`done`), tabela `tasks`, sem escrita direta pela API (toda mudança passa por função `SECURITY DEFINER`: `create_task`, `update_task`, `set_task_status`, `delete_task`, mais o helper `is_contract_manager`, que reaproveita `is_contract_developer_side` já existente). RLS: cliente e participantes do contrato leem; ninguém mais.
- App: `src/features/tasks/` (schemas, queries, actions, `TaskForm`, `TaskBoard`) e nova seção "Quadro de tarefas" em `/contratacoes/[id]`, com formulário de nova tarefa, edição, exclusão e botões para mover entre colunas; some a edição/exclusão/criação (só leitura) quando o contrato não está mais ativo.
- **Fora desta entrega** (como a própria issue #12 avisa, maior que cabe de uma vez): chat de equipe (D-91 já decide, falta implementar), arquivos/Storage (precisa ADR própria, igual ADR 0009 mas bucket novo) e Guardian no workspace (D-104 já deixa isso para quando o workspace existir, agora existe em parte — ainda não entra nesta fatia). Calendário e relatórios também ficam para depois.
- Testes: `tests/db/tasks.db.test.ts` (16, RLS e permissões via PGlite) e `tests/unit/tasks-logic.test.ts` (9, schema e mensagens de erro). Suíte: 938 vitest, lint, typecheck e build passam. **Sem a migration aplicada ao `nova-dev`, a seção não funciona de verdade; E2E e navegador não foram executados por isso.**

## 2026-12-15 — Recomendações de equipes (issue #14)
- Decisão D-105 aprovada (`docs/product/DECISIONS.md`, `docs/specs/novadev-areas.md`): estende o Match (D-101) às equipes nos dois sentidos — "Encontrar equipes" (empresa, 3.7) e dashboard "Minhas equipes" (5.1) — usando só o campo `tecnologias` curado do perfil público da equipe (D-86), nunca a tag bruta de integrante que não autorizou aparecer. Resolve as 2 decisões pendentes da issue #14.
- **Não é código.**

## 2026-12-15 — Escopo dos módulos de IA (Match, Copilot, Team Builder, Guardian)
- Decisões D-101 a D-104 aprovadas (`docs/specs/novadev-areas.md`, `DECISIONS.md`), resposta ao item 1 da seção 3: Match e Team Builder por regra determinística de tags em comum (sem LLM); Copilot generaliza o assistente existente (D-61 a D-64) para rascunho de proposta e de bio; Guardian, por ora, só no escopo de moderação (agrupa denúncias, sinaliza prioridade, nunca lê chat sem denúncia aberta nem decide sozinho) — workspace de equipe fica fora até a seção 5.6 existir. Desbloqueia #12, #14 e a seção 3.7 de moderação.
- **Não é código.** Nenhuma migration, rota ou tela criada. Próximo passo: detalhar a spec própria de cada módulo antes de implementar.

## 2026-12-12 — Assistente de IA: menos tempo de resposta (raciocínio do Gemini)
- Medido no site com modelo real: as chamadas que só pedem a ferramenta levam cerca de 1 s; a resposta final (2,6 a 4 mil tokens) leva de 15 a 29 s, e uma execução chegou a 44 s, perto do limite de 45 s do spec. O Gemini 3.6 raciocina por padrão (nível médio) e esses tokens contam como saída.
- Nova variável opcional `GEMINI_THINKING_LEVEL` (`minimal`, `low`, `medium` ou `high`), enviada como `generationConfig.thinkingConfig.thinkingLevel`. Vazia = comportamento de antes. Documentada em `.env.example`. O valor a usar em produção sai de medição no site, não de palpite.

## 2026-12-12 — Assistente de IA: uma consulta ao catálogo basta
- Primeiro teste com modelo real (Gemini, no site publicado): para algumas ideias o assistente falhava com "não conseguiu concluir esta etapa". Nos logs, o modelo chamava `get_skill_catalog` uma vez por habilidade (`query` curta) e estourava as **5 iterações** do spec (seção 8), que não mudaram.
- Correção sem mexer nos limites: `get_skill_catalog` sem filtros agora devolve até **50** habilidades (antes 25; o catálogo tem 45), e o prompt manda consultar **uma vez, sem filtros**, e responder. Eval novo cobre o limite e a orientação. Verificado no site: a ideia que falhava passou a levar 2 iterações e 1 consulta.
- Ambiente: o `gemini-3.8-flash` dava 503 (sobrecarga); o deploy usa `gemini-3.6-flash`. O Groq ficou configurado, mas desligado (`llama-3.3-70b-versatile` foi descontinuado em 16/08/2026; `gpt-oss-120b` recebe 400 na segunda chamada; `qwen3.8-27b` repetia a consulta ao catálogo).

## 2026-12-11 — Redesign, direção C (vivo e gráfico)
- **Tema claro como padrão** (D-99), com dois registros: *vitrine* (home e páginas públicas: bordas de tinta, sombra dura, destaque limão) e *trabalho* (telas de uso diário: calmo, sem sombra dura). A classe `dark` saiu do `<html>`; o tema escuro fica para depois.
- **Tokens** (`src/app/globals.css`): fundo `#FBF8F1`, tinta `#101326`, cartão branco, creme da vitrine `#FFF8E7`, limão `#C6F432`. Para texto sobre fundo claro: `primary-text` `#5B3FE0`, `info` `#1B64C8`, `success` `#12794F`, `destructive` `#C4262E`. O azul e o verde da marca seguem como `brand-blue`/`brand-green` para marcas que não são texto. Novos utilitários `sticker`, `sticker-sm` e `marker`; `panel` passou a ser sólido.
- **Logo provisória**: `NovaMark` com três variantes (`tile`, `shadow`, `symbol`) e `src/app/icon.svg` no lugar do `favicon.ico`. A identidade ainda precisa de validação (CLAUDE.md).
- **Componentes**: `Button` ganha as variantes `bold`, `bold-outline` e `highlight` (vitrine); o botão padrão perdeu o brilho roxo; campos têm fundo branco; links usam `primary-text`.
- **Home** refeita (cartões em adesivo no lugar da cena Three.js). Removidos `nova-burst.tsx` e as dependências `three` e `@types/three`. Os textos e os títulos da home não mudaram.
- **Integração com o `main` (reforma visual "menos cara de template", logo abaixo):** mantida a direção C e aproveitado o que não briga com ela: família tipográfica única (Schibsted Grotesk) no lugar de Bricolage, raio pequeno e único (`--radius: 0.375rem`) no registro trabalho, `panel` sólido, `figures`, `brief-rise`, listas em linhas e o briefing de exemplo da home (agora numa seção própria logo depois do hero, marcado como exemplo). A vitrine usa cantos maiores de forma explícita. A decisão de design passou de D-83 para **D-99**, porque o `main` já usava D-83 a D-98.
- Teste de tokens recalibrado para a paleta clara (35 casos, incluindo pares novos). Lint, typecheck e testes unitários (667) passam. `build`, e2e e telas logadas **não** foram executados.
- **Telas internas (registro trabalho):** campos, caixa de seleção, opção e área de texto com fundo branco; alerta de erro com borda; título de página menor (`PageShell`); resumo de progresso sem o brilho desfocado e barra de progresso em cor chapada; medalhas sem brilho verde; iniciais do avatar "Ouro" em tinta (branco sobre amarelo era ilegível). Conferido no navegador, em desktop e mobile, com uma página temporária de exemplo (removida): cartões de projeto e de desenvolvedor, progresso, medalhas, status, avatares, formulário, chat e lista.
- Pendente: telas logadas reais não foram vistas (exigem Supabase); decidir o tema escuro; o menu do topo ainda quebra em duas linhas no celular quando deslogado; iniciais brancas sobre os degradês "Aurora" e "Brasa" têm contraste baixo (já era assim).

## 2026-12-11 — Reforma visual: menos cara de template
- **Base** (`globals.css`, `layout.tsx`, `button.tsx`): uma família tipográfica (Schibsted Grotesk) no lugar de Bricolage + Geist; raio único e pequeno (`--radius` 0,375 rem); `panel` agora é superfície sólida (antes translúcida); removidos o brilho roxo no fundo de toda página, a sombra luminosa do botão principal e o degradê da barra de progresso. Cores da marca inalteradas (D-20/D-21). Novo utilitário `figures` (algarismos alinhados à linha de base).
- **Home**: título à esquerda e um briefing de projeto de exemplo, marcado como exemplo, com os campos reais de um projeto (sem números nem depoimentos inventados); uma única animação de entrada; removidos `NovaBurst` e a legenda dele.
- **Listas em linhas**, não em cartões: projetos (`ProjectCard`, também em `/empresas/[id]`), desenvolvedores, equipes, meus projetos e minhas propostas. O que decide (remuneração, vagas, propostas) fica alinhado em colunas à direita; fatos do perfil viram lista (`FactList`) sem "A · B · C".
- **Contraste**: ao trocar o cartão translúcido por sólido, o selo do papel em `/perfil` e as missões concluídas (`opacity-80`) caíram abaixo de 4,5:1 no axe; corrigidos (selo com borda e fundo navy; missão concluída sem opacidade).
- Testes: 2 asserções que liam o texto "A · B · C" passaram a ler a lista. Vitest 881; lint, typecheck e build passam. E2E chromium completo: 72 passaram e 4 falharam; 2 eram contraste (corrigidos) e 2 passam ao repetir. Os arquivos afetados passam por inteiro.

## 2026-12-11 — Upload de imagens com prévia de moderador (ADR 0009, D-96 a D-98)
- Migration `20261217100000_profile_images.sql` (**não aplicada**): bucket privado `images` (JPEG, PNG, WebP; 4 MB), tabela `profile_images` (uma por dono e finalidade; status `pending`/`approved`/`rejected`; leitura só do dono; sem escrita pela API), policies em `storage.objects` (dono escreve só no próprio prefixo `p/<id>/`; liderança em `t/<equipe>/`) e funções `register_profile_image`, `remove_profile_image`, `get_public_image_paths` (só aprovadas e de dono público agora, então a imagem sai do ar quando o perfil volta a ser privado), `list_pending_images` e `review_profile_image` (staff com 2FA, motivo obrigatório ao rejeitar, auditoria, notificação ao dono, ninguém revisa a própria imagem).
- Regras: programador só `photo`; empresa `logo` e `cover`; equipe só `logo` (liderança). Foto até 2 MB, logo 2 MB, capa 4 MB. Enviar outra imagem substitui a anterior e volta a `pending`.
- App: `features/images` com validação **pelo conteúdo** (assinatura JPEG/PNG/WebP, tamanho, dimensões 100 a 4096 px, capa com 600 px de largura mínima; SVG e demais tipos recusados; sem dependência nova), actions de envio, remoção e revisão (limite de 10 envios a cada 10 min pelo rate limit persistente), URLs assinadas de 1 h geradas no servidor, campo de envio em `/perfil` (foto do programador; logo e capa da empresa) e em `/equipes/[id]` (logo, liderança), exibição nos perfis públicos de programador, empresa e equipe, e fila em `/moderacao/imagens`.
- Server actions aceitam corpo de até 5 MB (`next.config.ts`).
- Fora desta entrega: imagem nos cartões das listagens, apagar arquivos ao excluir a conta (o app não tem exclusão de conta), portfólio.
- Testes: `profile-images.db.test.ts` (17, com stub de Storage no harness), `image-rules.test.ts` (5), `profile-images.test.tsx` (16). Suíte: 881 vitest, lint, typecheck e build passam. **E2E contra o Storage real ainda não executado: exige a migration aplicada no `nova-dev`.** O harness PGlite não cobre o Storage de verdade.

## 2026-12-11 — Content-Security-Policy (sem nonce)
- `next.config.ts` envia CSP: `default-src 'self'`, scripts e estilos `'self' 'unsafe-inline'` (`'unsafe-eval'` só em desenvolvimento), imagens e conexões só do site e do host do Supabase (lido de `NEXT_PUBLIC_SUPABASE_URL`), `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'` e `upgrade-insecure-requests` em produção.
- **Nonce não foi feito**: a documentação do Next exige renderização dinâmica e declara o PPR incompatível; o app usa `cacheComponents`. Então XSS por script inline não é bloqueado pela CSP. Registrado como pendente em `docs/quality/SECURITY.md`.
- Verificado: build de produção sem violações no console em `/`, `/entrar`, `/projetos` e `/perfil` (logado); E2E de marketplace, convites e perfil: 29 passaram e 1 falhou por compilação a frio (a mesma asserção passa 3/3 isolada).

## 2026-12-11 — Rate limit persistente do assistente de IA
- Migration `20261216100000_rate_limits.sql` (**não aplicada**): tabela `rate_limits` (sem policy; anon e authenticated não leem nem escrevem) e função `consume_rate_limit(chave, máximo, janela em segundos)`, atômica, que devolve 0 quando permitido ou os segundos de espera. Só o `service_role` executa.
- App: `features/ai/server/persistent-rate-limit.ts` usa a função e cai para o limitador em memória se o banco falhar (nunca abre o orçamento por completo, nem bloqueia todos). `chatLimiter` e `confirmLimiter` passaram a ser assíncronos nas 3 rotas do assistente. Os nonces de confirmação continuam por instância.
- Testes: `rate-limits.db.test.ts` (5) e `persistent-rate-limit.test.ts` (4). **Sem a migration aplicada, o app usa o fallback em memória** (a chamada falha e cai no limitador local).

## 2026-12-11 — Ajustes visuais das listagens
- A lista de tecnologias de `/desenvolvedores` e `/equipes/explorar` agora fica numa seção recolhida ("Filtrar por tecnologia"), aberta sozinha quando há tags escolhidas; os resultados aparecem logo. A dica do filtro de equipes fala em "equipes". O filtro de equipe na gestão da equipe segue como antes. Teste E2E de tags ajustado para abrir a seção.
- Verificado: console do navegador sem erros nas listagens, em favoritos e em perfil, com dados reais. lint, typecheck, build e vitest (834) passam; E2E de tags, marketplace e perfil de equipe: 21/21.

## 2026-12-11 — ADR 0009: armazenamento de imagens (proposto)
- `docs/adr/0009-image-storage.md`: Supabase Storage com dois buckets, escrita só pelo dono, limites por tipo e tamanho verificados no servidor, SVG proibido, imagem some quando o perfil volta a ser privado. **Nada implementado.** Quatro pontos abertos (moderação prévia ou posterior, foto de rosto, cota, verificação automática) esperam decisão.

## 2026-12-11 — Convite de empresa a programador ou equipe para um projeto (spec 3.6/3.7, D-87)
- Migration `20261215100000_project_invitations.sql` (aplicada ao `nova-dev`): tabela `project_invitations` (leitura só da empresa dona; sem escrita pela API) e funções `invite_to_project` (só empresa dona de projeto **publicado**; alvo precisa estar público agora; um convite pendente por projeto e alvo; máx. 20 pendentes por projeto; convite de equipe vai à liderança), `cancel_project_invitation`, `respond_to_project_invitation` (só o convidado ou a liderança da equipe), `list_my_project_invitations` e `list_project_invitations`.
- **Convite não é proposta nem contrato** e não envolve pagamento (D-95): aceitar só avisa a empresa; quem aceitou segue pelo fluxo normal de proposta.
- App: "Convidar para projeto" nos cartões de `/desenvolvedores` e `/equipes/explorar`; página `/convites` (programador/liderança aceita ou recusa); seção "Convites enviados" em `/meus-projetos/[id]` com cancelamento; item "Convites" no menu do programador; notificações de convite, aceite e recusa.
- Testes: `project-invitations.db.test.ts` (15), `project-invitations.test.tsx` (9); suíte vitest, lint, typecheck e build passam. E2E `project-invitations-flow.spec.ts` (5, com axe) contra o `nova-dev`: 5/5 (a primeira execução estourou o timeout de 30 s por compilação a frio do servidor de dev; com `--timeout=90000` passa). Mobile não executado.

## 2026-12-11 — Marketplace: filtros, equipes públicas e favoritos (spec 3.6/3.7, D-87)
- Migration `20261214100000_marketplace_search.sql` (aplicada ao `nova-dev` pelo SQL Editor): `search_developers_filtered` (tags com TODAS + disponibilidade, nível, modalidade, localização; só perfis públicos; só logados), `search_public_teams` (só equipes que publicaram, D-86; sem `leader_id`), tabela `favorites` (leitura só do dono; escrita só por `set_favorite`, só empresas, só alvo público agora, máx. 200) e `list_my_favorites` (some quem ficou privado). Sem ranking por XP; mais recentes primeiro. `%` e `_` na localização são literais.
- App: filtros em `/desenvolvedores` (cartão mostra título, disponibilidade, nível, modalidade, local); nova `/equipes/explorar`; nova `/favoritos` (empresas); menu da empresa ganha Equipes e Favoritos. Valores de filtro fora da lista são ignorados na URL.
- Pendente: convite de empresa a programador/equipe para um projeto (D-87); mobile não executado.
- Testes: `marketplace.db.test.ts` (20), `marketplace.test.tsx` (10); suíte vitest, lint, typecheck e build passam. E2E contra o `nova-dev`: `marketplace-flow` 6/6 (com axe). Suíte chromium completa: 77 passaram e 1 falhou (`community-flow`, resposta do desenvolvedor, `ECONNRESET` do servidor de teste); isolado, 5/5. `test:rls` 61/63 (as 2 falhas conhecidas de estado do banco).

## 2026-12-11 — Perfil público da equipe (Fase 3A.3, spec 5.2, D-84, D-86)
- Migration `20261213100000_team_profile.sql` (aplicada ao `nova-dev` pelo SQL Editor em 5 partes, a pedido da pessoa responsável): em `teams`, descrição, especialidades, disponibilidade, modalidade, localização e `is_public` (padrão privada; **publicar exige descrição de 20+ caracteres**, regra no banco, então equipes existentes seguem privadas); `team_members.show_public` (padrão `false`); tabela `team_skills` (tecnologias do catálogo, até 15); funções `update_team_profile`, `set_team_skills` (só a liderança) e `set_my_team_visibility` (só a própria linha); leituras públicas `get_public_team`, `public_team_skills` e `public_team_members`, que devolvem só colunas públicas (**a tabela `teams` não é aberta a visitantes**: isso exporia `leader_id`).
- App: `/equipes/[id]` passa a servir o mesmo endereço para dois públicos: integrantes veem a gestão (com o formulário do perfil público e o seletor de tecnologias para a liderança e a opção "Mostrar meu nome" para cada integrante); qualquer outra pessoa (visitante, contratante, outro desenvolvedor) vê o perfil público, ou 404 se a equipe é privada. Antes, quem não era desenvolvedor era redirecionado.
- Refatorações pequenas para não duplicar: `SelectField` virou `components/form/select-field.tsx`; `optionalText`, `optionalChoice` e `commaList` são exportados de `identity/schemas.ts` (idiomas e especialidades usam a mesma lista por vírgula); `SkillPicker` aceita ação, título e textos próprios (o do perfil continua o padrão).
- Fora desta entrega: busca/listagem pública de equipes por empresas (3.7), logo e capa (3B), portfólio coletivo, reputação da equipe, funções além da liderança, solicitações de entrada. A equipe que propôs a um projeto não vê mais o perfil privado como público.
- Observação: o dono de um projeto que recebeu proposta da equipe e a pessoa convidada continuam lendo a linha de `teams` por política antiga (D-45/RLS); isso inclui os campos novos mesmo com a equipe privada. Não vira público.
- Testes: `tests/db/team-profile.db.test.ts` (21), `team-profile.test.tsx` (14, schemas, ações e interface). Suíte: 780 passando; lint, typecheck e build passam. **E2E contra o `nova-dev`** `team-profile-flow.spec.ts`: 8/8 (com axe). Suíte chromium completa: 73 passando, 0 falhas. `test:rls`: 61/63, as 2 falhas conhecidas de estado do banco. Mobile não executado. Antes de aplicar a migration, os fluxos de equipe existentes já seguiam passando (`community-flow` e `skills-tags-flow`); o teste "membro e contratante não têm a busca" foi atualizado para o D-86 (contratante agora vê 404, não é redirecionado).
- Também corrigido: `skills-tags-flow` › convite de equipe esperava o aceite pelo desaparecimento do botão (que some quando a ação *começa*); agora espera o texto do convite sumir e recarrega até o líder ver o integrante. Era o defeito do teste, não da tela.

## 2026-12-11 — Perfil da empresa validado no `nova-dev`
- Migration `20261212100000_company_profile.sql` aplicada pelo SQL Editor, em 5 partes, a pedido da pessoa responsável.
- E2E `company-profile-flow.spec.ts`: 7/7 contra o banco real (com axe). Corrigido um seletor do próprio teste (`exact: true`).
- Suíte chromium completa: 63 passando, 1 falha em `skills-tags-flow` › convite de equipe (o líder não vê "Já é integrante" depois do aceite). Falhou nas duas execuções completas desta sessão e passou 7/7 isolada; **não** é do perfil da empresa, mas deixou de ser eventual: precisa de investigação própria.
- `test:rls`: o teste "perfil de cliente não pode ser público" codificava o D-28 e foi trocado pelo comportamento do D-85 (a empresa publica e volta a privado). Resultado 61/63; as 2 falhas são as conhecidas (estado do banco compartilhado).
- Mobile não executado.

## 2026-12-11 — Perfil da empresa (Fase 3A.2, spec 3.2, D-85)
- Migration `20261212100000_company_profile.sql` (**NÃO aplicada ao `nova-dev`**): setor, ano de fundação e tamanho em `profiles`; contas `client` podem publicar o perfil (padrão privado); LinkedIn da empresa é a página `/company/` (o de pessoa, `/in/`, só para desenvolvedor); política de leitura pública de empresas; tabela `company_contacts` (e-mail e telefone comerciais, privados salvo se a empresa os publicar e o perfil for público; escrita só por `set_company_contact`); `company_public_stats` (projetos publicados e concluídos, só de empresa pública). Reaproveita `display_name` (nome), `bio` (descrição), `location`, `website_url`, `linkedin_url`. A constraint antiga que proibia perfil público de contratante foi substituída.
- App: `companySchema`, `updateProfileAction` por papel (lê o papel antes de validar; empresa grava os campos de empresa e o contato por função), seção "Perfil da empresa" em `/perfil`, `CompanySummary` e nova página pública `/empresas/[id]` (`noindex`, 404 para perfil privado, para desenvolvedor e para id inválido) com projetos publicados e contadores. Leituras em consultas separadas; se não puderem ser lidas, a seção some para não apagar dados ao salvar.
- Regra substituída: D-28 (perfil `client` nunca público) e D-35 (parte). Os testes que a codificavam foram atualizados.
- Fora desta entrega: logo e capa (Storage, 3B), avaliações recebidas pela empresa (a política de avaliações públicas só cobre desenvolvedores), verificação da empresa, usuários da empresa, outras redes sociais além do LinkedIn (decisão da pessoa responsável: só informações verificáveis).
- Testes: `tests/db/company-profile.db.test.ts` (27 no total com os de perfil), casos em schemas, ações, `company-ui.test.tsx`. Suíte: 745 passando; lint, typecheck e build passam. **E2E** `tests/e2e/company-profile-flow.spec.ts` (7, com axe) escrito, mas **ainda não executado** (ignorado até aplicar a migration).

## 2026-12-10 — Perfil profissional do programador (Fase 3A.1, spec 4.2)
- Migration `20261211100000_profile_professional.sql` (aplicada ao `nova-dev` pelo SQL Editor em 2026-12-10, a pedido da pessoa responsável; a senha do banco no `.env.local` estava desatualizada, então o CLI não conseguiu aplicar): colunas opcionais em `profiles` (título, especialidade, experiência em níveis Iniciante/Júnior/Pleno/Sênior, localização, idiomas, disponibilidade, preferência de trabalho, LinkedIn, site), checks de formato, constraint que só permite preenchê-las a `developer` e `grant update` por coluna (mesmo padrão do GitHub). Nível e disponibilidade são **autodeclarados**, sem verificação.
- App: `professionalSchema` (normaliza LinkedIn e site, limita idiomas a 8), `updateProfileAction` grava os campos só para desenvolvedor, seção "Perfil profissional" em `/perfil` e `ProfessionalSummary` no perfil público. A leitura é uma consulta separada (`getProfessionalProfile`): sem a migration, o resto do perfil continua funcionando e a seção some.
- Sem a migration, salvar o perfil de um desenvolvedor falha (a ação grava as colunas novas).
- **E2E contra o `nova-dev`:** novo `tests/e2e/profile-professional-flow.spec.ts` (4, com axe WCAG): preencher e normalizar, perfil público para visitante, valores inválidos recusados, contratante sem a seção. Suíte chromium completa: 52 passando e 1 falha no convite de equipe (`skills-tags-flow`), que passou 7/7 ao reexecutar (flaky). `test:rls`: 61/63, as mesmas 2 falhas já conhecidas. Mobile não executado.
- Fora desta entrega: faixa de orçamento (a spec não define a unidade) e "solicitar verificação" (sem critério). A regra de "perfil completo" (D-70, D-81) não mudou.
- Testes: `tests/db/profile-professional.db.test.ts` (17), mais casos em schemas, ações e `profile-professional-ui.test.tsx`. Suíte: 704 passando; lint, typecheck e build passam.

## 2026-12-10 — Fase 1 da spec das áreas: navegação por papel e breadcrumbs
- Decisões D-83 a D-95 aprovadas (`docs/specs/novadev-areas.md`, `DECISIONS.md`); as 11 decisões antigas afetadas estão marcadas como "substituída em parte". **Financeiro e pagamentos adiados** (D-95): só exemplo rotulado no futuro, nada implementado.
- Navegação: lista única por papel em `components/layout/nav-config.ts` (só rotas existentes); menu lateral em telas grandes (`app-sidebar.tsx`, só logados, em `<Suspense>`), menu em tela pequena (`mobile-nav.tsx`) e `breadcrumbs.tsx`, usado em contratação, equipe, meu projeto (e edição) e conversa via `PageShell`. O cabeçalho deixa de duplicar os links do usuário logado. Sem dependência nova.
- Correção de diagnóstico: as páginas dinâmicas já tinham estado de carregamento (`Suspense` com skeleton); não foram criados `loading.tsx`.
- Fora desta entrega: sino de notificações (sem tela), busca global (sem índice), itens de menu da spec sem página (Workspace, Financeiro, Comunidade).
- Testes: `tests/unit/nav-config.test.tsx` (5). Suíte: 659 passando; lint, typecheck e build passam. E2E chromium: 48 passando; 1 falha de timeout na primeira execução (`contracting-flow`) que passou 6/6 ao reexecutar sozinha. Mobile não executado.

## 2026-12-10 — Merge do main (tags de habilidades) na branch de gamificação
- Conflitos resolvidos em `desenvolvedores/[id]/page.tsx` (projetos concluídos + tags) e `auth-nav.tsx` (link "Desenvolvedores" mantido; "Projetos" só para desenvolvedor).
- Migration das tags renomeada para `20261210100000_profile_skills.sql`: o timestamp `20261209100000` colidia com `avatar.sql`. Aplicada ao `nova-dev` pelo SQL Editor (fora do histórico do CLI: rode `supabase migration repair --status applied 20261210100000` antes do próximo `db push`).
- E2E das tags executado contra o `nova-dev`: 7/7 passando (chromium). Corrigidos dois defeitos do teste da equipe: esperar o aceite do convite terminar e usar `reload()` (o `goto` para a mesma URL não recarrega).
- `test:rls`: 61/63. Falham `gamification.rls` (badges extras do usuário de teste) e `phase3-6.rls` › reviews (espera zero avaliações públicas, mas o banco compartilhado já tem uma): dependem do estado dos dados, não das tags.

## 2026-12-09 — Avatar do desenvolvedor ligado à gamificação
- **Avatar:** iniciais em degradê. O desenvolvedor escolhe uma cor e uma moldura em "Meu perfil". Cores: Aurora e Mar livres; Brasa, Mata e Ouro vêm das medalhas "Contratado(a)", "Primeira entrega" e "Cinco estrelas". Molduras: Anel (nível 2), Duplo (3), Brilho (4) e Coroa (5). Aparece no perfil público e no menu da conta.
- **Segurança:** a regra de desbloqueio fica no banco. Migration `20261209100000_avatar.sql`: colunas `avatar_color` e `avatar_frame` (sem permissão de escrita direta), `my_avatar_unlocks()` e `set_my_avatar()`. Uma moldura escolhida é pública, então revela que a pessoa chegou àquele nível; é uma escolha dela, como a das medalhas (D-67).
- **Progresso:** mostra a próxima moldura a desbloquear.
- **Menu da conta:** o círculo com o avatar substitui "Meu perfil" e "Sair" na barra. O item "Projetos" saiu do menu do contratante.
- Testes: `tests/db/avatar.db.test.ts` (8) e `tests/unit/avatar-picker.test.tsx` (6).
- Pendente: foto de perfil de verdade (exige Storage e migration).

## 2026-12-08 — Novo visual da home, GitHub e projetos concluídos no perfil
- **Home:** hero com cena Three.js (`src/components/home/nova-burst.tsx`): a Nova é uma estrela que explode e os pontos (desenvolvedores, projetos, equipes) se assentam em três órbitas nas cores da marca. `three` carregado sob demanda; `prefers-reduced-motion` mostra um quadro estático; sem WebGL, o fundo estático permanece. Seção "Do projeto à avaliação" (sequência real), conteúdo de "disponível" atualizado.
- **Tipografia:** títulos em Bricolage Grotesque, corpo em Geist. Redução de movimento respeitada globalmente.
- **Perfil do desenvolvedor:** campo GitHub (aceita `usuario`, `github.com/usuario` ou a URL; sempre salvo como `https://github.com/usuario`) e lista "Projetos concluídos na Nova" (título, mês e nota publicada).
- **Migration `20261208100000_profile_links.sql`** (aplicada ao `nova-dev`): `profiles.github_url` com validação no banco e `developer_completed_projects(uuid)`, que só devolve título, data e nota de contratos concluídos de perfis públicos.
- Dependência nova: `three` (+ `@types/three`). Testes: `tests/db/profile-links.db.test.ts` (7), mais casos em `identity-schemas`, `identity-forms` e `identity-actions`.
- Fora desta entrega: redesenho das demais telas (herdam só a tipografia).

## 2026-12-09 — Tags de habilidades: roteiro E2E (Passo 5, parcial)
- Novo `tests/e2e/skills-tags-flow.spec.ts` (7 testes, só desktop, com axe WCAG): tags no perfil e no perfil público; limite de 15; contratante sem a seção; listagem só para logados; filtro por todas as tags (perfil privado e tag desconhecida); busca e convite pela liderança com aceite; membro comum e contratante sem a busca. Pulado sem Supabase ou sem a migration `20261210100000_profile_skills.sql`.
- **Nunca foi executado contra o banco real** (a migration não está aplicada). Passa por lint, typecheck e `playwright --list`; sem Supabase os 7 são pulados sem erro.
- Achado e corrigido: `public-site.spec.ts` › "a malformed developer id shows the not-found page" falhava **sem** `.env.local`, também com a página original da `main` (a página chamava `getViewer()` antes de validar o id). Agora `/desenvolvedores/[id]` valida o id antes de tocar na sessão ou no banco. E2E completo sem Supabase: 33 passando, 75 pulados, 0 falhas.
- Pendente: executar o E2E, ajustar o que a primeira execução revelar e fazer a revisão final.

## 2026-12-09 — Tags de habilidades: busca e convite na equipe (Passo 4)
- Em `/equipes/[id]`, só para a liderança (D-79): seção "Buscar por habilidade" com o mesmo filtro da listagem (todas as tags, até 5, 24 por página, `#buscar`). Sem tag não há busca. Cada resultado mostra "Convidar para a equipe" ou o estado ("Convite pendente.", "Já é integrante da equipe."); com 10 entre integrantes e convites pendentes não há botões. O convite por e-mail continua.
- Nova ação `inviteToTeamByProfileAction`. A migration (ainda não aplicada, por isso editada no próprio arquivo) passou a retornar `boolean` em `invite_to_team_by_profile`: `true` com convite pendente, `false` quando o alvo não é elegível (sem dizer o motivo, D-45), para a tela nunca afirmar "convite enviado" sem ter enviado.
- Novos `features/teams/components/team-candidates.tsx` e `searchDevelopersForTeam`; `DeveloperFilter` e `DeveloperCard` ganharam `action`/`clearHref` e `footer`. Sem dependência nova.
- Testes: 22 novos (ação, busca de equipe, URLs e o componente de candidatos); os de banco cobrem o retorno booleano. Suíte: 624 passando; lint, typecheck e build passam.
- Pendente: validar contra o banco real depois de aplicar a migration.

## 2026-12-09 — Tags de habilidades: listagem de desenvolvedores (Passo 3)
- Nova página `/desenvolvedores` (só usuários logados, D-78; depois de entrar a pessoa volta à mesma busca): lista paginada (24 por página) de perfis públicos, mais recentes primeiro (D-80), com filtro por tags que exige **todas** (D-77). O filtro é um formulário GET (`?tag=react&tag=nodejs`), compartilhável; categorias em `<details>`, abertas quando têm tag selecionada. Tags inexistentes na URL são ignoradas com aviso, mais de 5 usam as 5 primeiras com aviso, página fora do intervalo volta à primeira, e falha da busca mostra erro em vez de lista vazia.
- Novos `features/skills/filter.ts`, `server/search.ts` (chama `search_developers`), `components/developer-card.tsx` e `developer-filter.tsx`. Link "Desenvolvedores" no menu para quem está logado. Página com `noindex`. Sem dependência nova.
- Testes: 24 novos (`skills-filter`, `skills-search`, `skills-directory-ui`). Suíte: 602 passando; lint, typecheck e build passam.
- Pendente: validar contra o banco real depois de aplicar a migration.

## 2026-12-09 — Tags de habilidades: perfil (Passo 2)
- Novo `src/features/skills/`: seletor de tags em `/perfil` (só desenvolvedor; agrupado por categoria, busca sem distinção de acento, contador e limite de 15), ação `setProfileSkillsAction` (identidade da sessão, validação Zod, função `set_profile_skills`) e lista de tags no perfil público `/desenvolvedores/[id]`. Mensagens de erro do banco para `too_many_skills` e `invalid_skills` em `projects/errors.ts`. Sem dependência nova.
- Segurança de edição: se as tags atuais não puderem ser lidas, `/perfil` mostra um aviso em vez do seletor, para que salvar a partir de uma seleção vazia não apague as tags reais.
- Testes: 28 novos (`tests/unit/skills-schemas.test.ts`, `skills-actions.test.ts`, `skills-ui.test.tsx`). Suíte: 578 passando; lint, typecheck e build passam.
- Pendente: validar contra o banco real (E2E e teste manual) depois de aplicar a migration.

## 2026-12-09 — Tags de habilidades: banco (Passo 1)
- Decisões D-76 a D-82 (limite de 15 tags, filtro E, listagem só para logados, busca só pela liderança, mais recentes primeiro, D-70 inalterada, catálogo por migration).
- Migration `20261210100000_profile_skills.sql` (**não aplicada ao banco remoto**): tabela `profile_skills` com RLS (leitura segue a privacidade do perfil, sem escrita pela API) e funções `set_profile_skills`, `search_developers`, `search_developers_for_team` e `invite_to_team_by_profile`.
- Testes: 31 novos em `tests/db/profile-skills.db.test.ts` (limite, duplicatas, privacidade, filtro E, paginação, busca e convite da liderança, cascatas). Suíte completa: 550 testes passando. Um teste achou um erro real na migration (`require_role` dentro de função `SECURITY INVOKER`), corrigido antes de entregar.
- Pendente: aplicar a migration ao `nova-dev`, testes de RLS remotos, telas (Passos 2 a 4).

## 2026-12-09 — Planejamento das tags de habilidades (só documentação)
- Decisões D-73 a D-75: tags são as habilidades do catálogo `skills`, sem tags livres e sem nível de proficiência; escopo inicial é perfil, filtro e montagem de equipe (tags em projetos ficam para depois).
- Novos `docs/specs/skills-tags.md` (rascunho, com pontos a aprovar na seção 8) e `docs/adr/0008-profile-skills.md` (proposto). Atualizados `DECISIONS.md`, `DATABASE.md` e `BUSINESS-RULES.md`.
- Achados no levantamento: não existe tela de listagem de desenvolvedores (só `/desenvolvedores/[id]`), e convites já são gravados por `invitee_id`, o que permite convidar a partir da busca.
- **Nenhum código nem migration criado.** Implementação depende da aprovação da spec.

## 2026-12-07 — Groq como provedor de reserva do assistente
- Decisão D-72. Novo `providers/openai-compatible.ts` (formato OpenAI de chat com tools) com o Groq como instância; `GROQ_API_KEY` e `GROQ_MODEL` (sem padrão); `AI_PROVIDERS` aceita `groq`. A Anthropic deixa de ser necessária (continua suportada).
- Testes: 16 novos em `tests/unit/ai-groq.test.ts`, inclusive troca Gemini → Groq e Groq → Gemini no meio de uma execução com ferramenta.
- Pendente: chave e modelo do Groq e verificação ao vivo do fallback.

## 2026-12-07 — Assistente de IA com mais de um provedor (Gemini + Anthropic)
- Decisão D-71. `AI_PROVIDERS` define a ordem (padrão `anthropic`, sem mudança para quem já usa só a Anthropic); se um provedor falha por cota, limite, credencial, modelo inexistente ou indisponibilidade, o próximo responde à mesma requisição e o que falhou descansa de 30 s a 5 min.
- Novo `src/features/ai/providers/` (`gemini.ts`, `fallback.ts`, `errors.ts`, `index.ts`); `src/lib/env/ai.ts` ganha `AI_PROVIDERS`, `GEMINI_API_KEY` e `GEMINI_MODEL` (sem modelo padrão). Sem dependência nova.
- Testes: 32 novos em `tests/unit/ai-providers.test.ts`, incluindo uma execução completa do agente com ferramenta pelo adaptador Gemini (`fetch` simulado) e o fallback entre provedores.
- Verificado ao vivo com o Gemini real (`gemini-flash-lite-latest`): catálogo, saída estruturada, recusa de publicar, injeção de prompt e a jornada completa no navegador (rascunho, edição com nova confirmação, salvar como rascunho). O fallback para a Anthropic só foi testado com provedores simulados (sem chave da Anthropic ainda). Ver ADR 0006, adendo.

## 2026-12-07 — Gamificação (F-07)
- Decisões D-65 a D-70 (Q9 resolvida), a partir de `docs/specs/gamification.md` seção 12, aprovada na conversa. Ajuste forçado (D-70): "perfil completo" = bio com 20 ou mais caracteres e perfil público, porque o perfil ainda não tem habilidades por pessoa.
- Migration `20261207100000_gamification.sql` (aplicada ao `nova-dev`): `badges` (10 iniciais), `xp_events`, `user_badges`, `challenges`, `gamification_freezes`; XP derivado de fatos por `gamification_sync`, chamado por gatilhos em propostas, contratos, avaliações, equipes e perfil e por `my_progress`; estorno automático quando o fato deixa de valer; funções de administrador (`create_challenge`, `end_challenge`, `reverse_xp_event`, `freeze_gamification`, `unfreeze_gamification`) com 2FA e auditoria; RLS sem escrita pela API.
- Telas: `/progresso` (desenvolvedor: nível, XP, missões, desafios, medalhas e escolha do que mostrar), medalhas escolhidas no perfil público (`/desenvolvedores/[id]`, sem XP nem nível) e `/admin/gamificacao` (desafios, estorno de XP, congelar conta). Link "Progresso" no menu do desenvolvedor.
- Testes: 23 de banco (`tests/db/gamification.db.test.ts`), 21 unitários (`tests/unit/gamification-ui.test.tsx`), 9 remotos de RLS (`tests/rls/gamification.rls.test.ts`) e 3 E2E com axe (`tests/e2e/gamification-flow.spec.ts`). O teste unitário achou um bug de validação (data ausente derrubava a ação) corrigido antes de entregar.
- Fora desta entrega: conquistas, recompensa em medalha nos desafios, administração do catálogo de medalhas, gamificação para contratantes.

## 2026-12-07 — Migrations aplicadas ao banco remoto e testes de RLS das fases 3 a 6
- As 12 migrations estão aplicadas ao projeto de desenvolvimento (`nova-dev`). O histórico remoto estava vazio embora as 8 primeiras já existissem; foram marcadas como aplicadas (`migration repair`) e as 4 restantes aplicadas (`review_report_target`, `notifications`, `reviews`, `skills_catalog`).
- Novo `tests/rls/phase3-6.rls.test.ts` (13 testes): privilégios reais de contratos, equipes, denúncias, comentários, chat, avaliações, notificações e catálogo; isolamento de notificações; funções de contratação inacessíveis a visitantes. Total remoto: 54 testes.
- E2E agora rodam contra o banco com as migrations aplicadas. Playwright passa a usar `workers: 1` porque os projetos desktop e mobile disputavam o mesmo backend.
- `npm run check`: lint, typecheck, 421 testes e build passando.
- Nota operacional: a conexão direta ao banco é só IPv6; em redes sem IPv6 use o pooler (porta 6543) com `--db-url`.

## 2026-12-02 — Assistente Nova (IA), Husky, revisor de PRs e cabeçalhos de segurança
- **Assistente de IA** (D-61 a D-64, `docs/specs/ai-assistant.md`, ADR 0006): `src/features/ai/` com loop limitado (5 iterações, 60 000 tokens, 45 s), tool `get_skill_catalog` (somente leitura) e `save_project_draft` (só pelo backend, com token de confirmação HMAC vinculado ao usuário e aos dados, de uso único), saída estruturada com Zod, defesa contra prompt injection, tratamento de falhas e log estruturado sem conteúdo do usuário. Rotas `POST /api/ai/project-assistant`, `/confirmation` e `/save`. Tela `/meus-projetos/assistente`, com link em `/meus-projetos/novo`.
- Migration `20261204100000_skills_catalog.sql` (**ainda não aplicada ao banco remoto**): tabela `skills` com cerca de 45 habilidades iniciais, leitura pública e escrita só pelo service role.
- Dependências: `@anthropic-ai/sdk` (cliente oficial do provedor) e `husky` (dev).
- **Husky:** `pre-commit` (lint e typecheck) e `pre-push` (testes); script `prepare`; `.gitattributes` mantém LF nos hooks.
- **Evals:** `npm run eval` (modelo simulado, sem custo); também rodam em `npm run test` e no CI. 26 evals, 11 testes de apoio e 5 de banco (catálogo): 421 testes no total.
- **Revisor de PRs:** `.github/workflows/pr-review.yml` (Claude, somente leitura, ignora forks e rascunhos, exige o secret `ANTHROPIC_API_KEY`; sem ele o job é ignorado).
- **Segurança:** cabeçalhos básicos em `next.config.ts` (nosniff, frame DENY, referrer, permissions, COOP, HSTS) e `poweredByHeader: false`.
- Variáveis novas: `ANTHROPIC_API_KEY`, `AI_MODEL` (opcional) e `AI_CONFIRMATION_SECRET` (ver `.env.example`).
- Bugs achados pelos próprios testes e corrigidos antes de entregar: o log apagava a contagem de tokens (nome de campo parecia credencial) e uma lista de mensagens vazia derrubava a validação.

## 2026-12-02 — Avaliações bilaterais na interface e proposta de gamificação
- Decisões D-57 a D-60 (Q10 resolvida): nota de 1 a 5, janela de 14 dias, publicação simultânea, contratante e desenvolvedores contratados se avaliam, média no perfil público, denúncia e ocultação pela moderação. Regras já estavam no banco (`20261203120000_reviews.sql`); agora estão documentadas em `docs/specs/reviews-notifications.md`.
- Telas: seção "Avaliações" em `/contratacoes/[id]` (avaliar, ver a sua, ver as recebidas, denunciar) e média com avaliações publicadas em `/desenvolvedores/[id]`. Componentes `ContractReviews` e `DeveloperReviews`.
- Home: "Avaliações entre as partes" passa de "Em breve" para "Disponível".
- Testes: `tests/unit/reviews-ui.test.tsx` (9 casos). Sem E2E até as migrations serem aplicadas.
- **Notificações:** o banco tem tabela e gatilhos (D-55 e D-56 citados na migration), mas não há decisão aprovada nem tela. Os números D-55 e D-56 ficam reservados.
- `docs/specs/gamification.md`: **proposta, aguardando aprovação** (Q9). Nenhum código nem migration.

## 2026-12-02 — Equipes, denúncias, comentários e chat (Fases 4, 5 e 6)
- Decisões D-44 a D-54 (Q3, Q7, Q8 e Q13 resolvidas), a partir das recomendações do projeto.
- Migrations `20261202100000_teams.sql` e `20261202110000_reports_comments_chat.sql` (**ainda não aplicadas ao banco remoto**): equipes, integrantes, convites (7 dias), modalidade de projeto, proposta de equipe, contratação de equipe; denúncias, ações de moderação com auditoria, comentários, conversas e mensagens com limite de envio; leitura de chat pela moderação só via denúncia, auditada.
- Telas: `/equipes`, `/equipes/[id]`, `/conversas`, `/conversas/[id]`, `/moderacao/denuncias`, `/moderacao/denuncias/[id]`, `/admin/auditoria`; comentários e denúncia em `/projetos/[id]`; modalidade no formulário de projeto; botão "Conversar" e "Denunciar" nas propostas; menu com Equipes e Conversas.
- Testes: 42 de banco novos (equipes, moderação, comentários e chat), 17 unitários e 1 E2E (com axe, *skipped* até aplicar as migrations); 348 testes unitários e de banco no total.
- `docs/specs/teams-moderation-chat.md` (implementada), ADR 0005.

## 2026-12-01 — Contratação individual (Fase 3)
- Decisões D-36 a D-43 (Q4, Q5 e Q28 a Q32 resolvidas): instantâneo imutável das condições, conclusão por confirmação das duas partes, `shortlisted`, vagas esgotadas rejeitam as demais, cancelamento com motivo auditado.
- Migrations `20261201100000_contracting_enums.sql` e `20261201110000_contracts.sql` (**ainda não aplicadas ao banco remoto**): `contracts`, `contract_participants`, funções `shortlist_proposal`, `reject_proposal`, `accept_proposal`, `confirm_completion`, `cancel_contract`, RLS e ajustes em `update_project`, `cancel_project` e `withdraw_proposal`.
- Telas: `/contratacoes` e `/contratacoes/[id]` (nova), ações de analisar e aceitar em `/meus-projetos/[id]`, estados novos em `/minhas-propostas` e `/projetos/[id]`; link "Contratações" no menu.
- Testes: 33 de banco (PGlite), 11 unitários e 1 E2E novo (com axe, *skipped* até aplicar as migrations); 288 testes unitários e de banco no total.
- `docs/specs/contracting.md` (implementada), ADR 0004.

## 2026-11-27 — Staff mínimo, projetos e propostas (Fases 2A e 2B)
- Migrations `20261127100000_staff_audit.sql` e `20261127110000_projects_proposals.sql` (**ainda não aplicadas ao banco remoto**): staff com 2FA obrigatório verificado no banco, auditoria, projetos com revisão prévia, propostas (só mensagem), RLS e funções para todas as escritas.
- Telas: `/projetos` (lista com busca e filtro), `/projetos/[id]`, `/minhas-propostas` (desenvolvedor); `/meus-projetos`, `/meus-projetos/novo`, `/meus-projetos/[id]`, `/meus-projetos/[id]/editar` (contratante); `/moderacao`, `/admin/equipe`, `/conta/seguranca` (staff, com 2FA por aplicativo autenticador).
- Testes de banco sem Docker com PGlite (`tests/db`, 62 testes) e 238 testes no total em `npm run check`.
- Dependência de dev: `@electric-sql/pglite`. Componente: Badge.
- ADR 0003 e `docs/specs/projects-proposals.md` (implementada, aguardando aplicação das migrations).

## 2026-11-26 — Decisões D-23 a D-26 e planejamento da Fase 2 (somente documentação)
- Aprovado: todo projeto é remunerado (D-23); vagas de 1 a 10, padrão 1 (D-24); revisão prévia por moderador (D-25); proposta só mensagem, sem edição (D-26). Q2, Q3 (individual), Q19 e Q20 resolvidas ou resolvidas em parte; novas Q22 a Q27.
- `docs/roadmap/ROADMAP.md`: nova Fase 2A (staff mínimo) antes da 2B (projetos e propostas), por causa de D-25.
- `docs/specs/projects-proposals.md`: proposta de especificação, **aguardando aprovação**. Nenhum código nem migration.
- Correção: `createClient` do servidor chama `connection()` (remove o aviso "Date.now() while prerendering" em desenvolvimento).

## 2026-11-26 — Site público, cadastro, login e perfil (Fase 1, parcial)
- Site público em português: home (sem números ou depoimentos inventados, com "disponível" e "em breve"), termos e privacidade **provisórios**, 404, erro e carregamento.
- Cadastro (18+ autodeclarado, papel, termos), login, recuperação e redefinição de senha, rota `/auth/confirm`, perfil editável e perfil público de desenvolvedor.
- Migration `supabase/migrations/20261126180000_identity_profiles.sql` (**ainda não aplicada ao banco**): `profiles`, `profile_private`, gatilho de cadastro, RLS e privilégios por coluna.
- `docs/specs/identity.md` (premissas provisórias Q1, Q6, Q11, Q12 e critérios de aceite) e ADR 0002.
- Testes: 128 unitários, 46 E2E (2 projetos, com axe) e `npm run test:rls` (exige a migration aplicada).
- Nova variável opcional `NEXT_PUBLIC_SITE_URL`. Dependência de dev: `@axe-core/playwright`.

## 2026-11-26 — Supabase remoto (dev): clientes e proxy (etapa 0.8)
- Dependências: `@supabase/supabase-js`, `@supabase/ssr`.
- `src/lib/supabase/` (`client`, `server`, `admin`, `proxy`) e `src/proxy.ts` (renovação de sessão com cabeçalhos anti-cache).
- Variável `NEXT_PUBLIC_SUPABASE_ANON_KEY` renomeada para `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (schema, testes, `.env.example`).
- `supabase/` inicializado (`config.jsonc`, `migrations/` e `tests/` vazias). Nenhuma migration; nenhuma tabela.
- Testes: clientes, proxy (cookies e cabeçalhos), fronteiras de segurança (nenhum Client Component importa módulos de servidor).
- Conexão verificada somente leitura; chaves nunca impressas.
- Pendente: Docker Desktop não inicia (Supabase local e testes pgTAP de RLS).

## 2026-11-26 — Design system base (etapa 0.7)
- shadcn/ui inicializado (Radix); componentes Button, Input, Label, Card e Skeleton.
- Tokens do Nova em `src/app/globals.css`, tema escuro padrão, com variantes acessíveis aprovadas (D-21).
- `layout.tsx`: `lang="pt-BR"`, título "Nova".
- Testes: `design-tokens.test.ts` (contraste WCAG 2.2 AA dos tokens reais) e `ui-components.test.tsx`; `vitest.setup.ts` com cleanup do Testing Library.
- `DESIGN-SYSTEM.md` com razões medidas; Q16 e Q17 resolvidas (D-21, D-22).

## 2026-11-26 — Validação de variáveis de ambiente (etapa 0.6)
- `src/lib/env/` (`schema.ts`, `public.ts`, `server.ts`) com Zod; `server.ts` usa `server-only`.
- Dependências: `zod`, `server-only`.
- `tests/unit/env.test.ts`: 9 casos (válido, inválido, sem vazamento de valores, regra do prefixo `NEXT_PUBLIC_`).
- `vitest.config.mts`: alias de `server-only` para um stub de teste.
- Verificado manualmente que importar `server.ts` em um componente de cliente faz o build falhar.

## 2026-11-26 — CI (etapa 0.5)
- `.github/workflows/ci.yml`: jobs `quality` (lint, typecheck, testes unitários e build) e `e2e` (Playwright/Chromium) em pull requests e pushes na `main`. Permissão mínima (`contents: read`), cancelamento de execuções antigas e relatório do Playwright anexado em caso de falha.
- **Ainda não executado:** depende de um repositório no GitHub.

## 2026-11-26 — Base da aplicação e ferramentas de teste (etapas 0.2, 0.3 e 0.4)
- Repositório Git inicializado (`main`), sem commits.
- Aplicação Next.js criada em `src/`, mesclada sem sobrescrever os documentos do kit (Q16: esta pasta).
- Vitest + Testing Library e Playwright configurados, com testes de fumaça.
- Scripts: `lint`, `typecheck`, `test`, `test:watch`, `e2e`, `check`.
- `docs/adr/0001-base-stack.md` registra versões e ajustes.
- `AGENTS.md`: bloco do Next.js sobre ler a documentação da versão instalada.
- `.gitignore`: entradas do gerador e `.claude/settings.local.json`.

# Changelog da documentação

## 2026-11-26 — Incorporação das decisões de produto aprovadas

### Criado
- `docs/product/DECISIONS.md`: registro das decisões D-01 a D-20, F-01 a F-10 e G-01 a G-04.
- `docs/CHANGELOG.md`: este arquivo.

### Alterado
- `docs/requirements/BUSINESS-RULES.md`: reescrito com as decisões aprovadas. Apêndice com as questões em aberto (Q0 a Q21).
- `docs/architecture/AUTHORIZATION.md`: matriz reescrita (resolve C6) e inclusão de staff, equipe, chat, comentários, avaliações e denúncias.
- `docs/architecture/DATABASE.md`: modelo conceitual atualizado (papel único por conta, equipes em propostas, chat, moderação, staff, gamificação), ainda sem schema físico.
- `docs/architecture/ARCHITECTURE.md`: estrutura com `src/`, novos módulos e fase de cada um.
- `docs/quality/SECURITY.md`: bloqueio de menores de 18, limitação da idade autodeclarada, 2FA, chat, moderação e staff.
- `docs/requirements/NON-FUNCTIONAL.md`: WCAG 2.2 AA, site responsivo sem PWA, pt-BR.
- `docs/design/DESIGN-SYSTEM.md`: WCAG 2.2 AA, novos componentes e registro do contraste das cores a validar.
- `docs/roadmap/ROADMAP.md`: reorganizado por fases aprovadas (resolve C1 a C4 e C8).
- `docs/SETUP-WINDOWS.md`: alinhado ao ambiente real (resolve C9).
- `README.md`: fontes de verdade e estado do pacote.
- `CLAUDE.md`: seção "Público" e referência ao registro de decisões.
- `docs/product/PRD.md`: apenas um aviso no topo indicando que o conteúdo da v0.1 está parcialmente superado.

### Pendente
- Salvar o PRD v1.0 consolidado em `docs/product/PRD.md` (aguardando o texto integral). Quando isso ocorrer, migrar as questões em aberto para o §10 do PRD.
