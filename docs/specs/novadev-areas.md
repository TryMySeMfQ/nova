# Especificação: áreas Empresa, Programador e Equipe (Novadev)

**Status:** **D-83 a D-94 aprovadas e D-95 aprovada com ajuste (Financeiro só como exemplo) em 2026-12-10**; **D-101 a D-106 (escopo de Match, Copilot, Team Builder, Guardian, recomendações de equipes e tarefas) aprovadas em 2026-12-15**; **D-108 (filtros de Explorar projetos, issue #20) aprovada em 2026-12-15**; registradas em `DECISIONS.md`. Os demais pontos da seção 3 seguem abertos e bloqueiam os módulos que dependem deles.
**Origem:** especificação detalhada fornecida pelo responsável do produto em 2026-12-10 (áreas Empresa, Programador e Equipe, fases 1 a 11).
**Precedência (aprovada na conversa):** onde esta especificação contradiz uma decisão D-xx anterior, ela **substitui** a decisão. A substituição só é registrada em `DECISIONS.md` (como "substituída por D-xx") depois que as decisões propostas na seção 4 forem aprovadas. Itens com implicação jurídica (pagamentos, LGPD, verificação) exigem especificação e revisão própria antes do código.
**Área da Equipe:** aprovada como **visão dentro da conta `developer`** (D-02 e D-03 mantidas). Não existe conta de equipe.

Referências: `docs/product/DECISIONS.md`, `docs/requirements/BUSINESS-RULES.md`, `docs/architecture/DATABASE.md`, specs existentes em `docs/specs/`.

## 1. Estado atual por seção da especificação

Legenda: **Concluída** (implementada e testada), **Parcial**, **Ausente**. Nenhuma tela é contada como concluída só por existir.

### Área da Empresa (`client`)
| Seção | Estado | Observação |
|---|---|---|
| 3.1 Dashboard | Ausente | Existem `/meus-projetos` e `/contratacoes`, sem painel com indicadores. Sem financeiro, prazos, atividades e recomendações. |
| 3.2 Perfil empresarial | Ausente | Perfil `client` só tem dados da conta. Sem logotipo, capa, setor, site, verificação. Exige Storage. |
| 3.3 Criar projeto (6 etapas) | Parcial | Formulário único (título, descrição, faixa em R$, vagas, modalidade) e assistente de IA. Faltam etapas, problema, objetivo, público, categoria, requisitos técnicos, prazo, prioridade, modelo de pagamento. |
| 3.4 Meus projetos | Parcial | Lista e ações existem. Faltam categorias da spec (recebendo candidaturas, em seleção etc.), progresso e entregas. |
| 3.5 Candidaturas | Parcial | Analisar, pré-selecionar, rejeitar, aceitar e chat existem. Faltam comparar, filtros, valor e prazo na proposta, "solicitar nova proposta". |
| 3.6 Encontrar programadores | Parcial | `/desenvolvedores` com filtro por tags (só logados). Faltam filtros (experiência, localização, disponibilidade, avaliação), favoritos, convite para projeto. |
| 3.7 Encontrar equipes | Ausente | Equipes não são públicas. |
| 3.8 Workspace | Parcial | Quadro de tarefas em `/contratacoes/[id]` (D-106). Sem arquivos, calendário, entregas, relatórios. |
| 3.9 Mensagens | Parcial | Chat 1:1 por proposta. Sem grupo, arquivos, notificações, conversa livre. |
| 3.10 Financeiro | Ausente | Só faixa em R$ informativa (D-08). |
| 3.11 Avaliações | Parcial | Nota única de 1 a 5 e comentário. Sem os 6 critérios. |
| 3.12 Configurações | Parcial | Segurança (2FA staff) e recuperar senha. Sem configurações de conta, notificações, exclusão. |

### Área do Programador (`developer`)
| Seção | Estado | Observação |
|---|---|---|
| 4.1 Dashboard | Ausente | `/progresso` tem XP e missões, sem painel geral. |
| 4.2 Perfil profissional | Parcial | Bio, GitHub, avatar, privacidade. Faltam título, especialidade, experiência, localização, idiomas, disponibilidade, preferências, LinkedIn, site, verificação. |
| 4.3 Habilidades | Parcial | Tags do catálogo (máx. 15), sem nível, sem experiência, sem projetos e certificações ligados. |
| 4.4 Portfólio | Ausente | Só "projetos concluídos na Nova". Exige Storage para imagem. |
| 4.5 Explorar projetos | Parcial | Busca, remuneração, tecnologia, prazo, nível desejado e favoritos (D-108). Perguntas é coberta pelos comentários existentes (D-50), sem filtro próprio. |
| 4.6 Explorar tarefas | Ausente | Não existe entidade tarefa. |
| 4.7 Minhas candidaturas | Parcial | `/minhas-propostas`. Faltam as categorias da spec e responder solicitações. |
| 4.8 Meus trabalhos | Parcial | `/contratacoes`. Sem tarefas, entregas, workspace. |
| 4.9 Minhas equipes | Parcial | `/equipes`: criar, convidar, aceitar, sair. Faltam logo, especialidades, projetos ativos, disponibilidade. |
| 4.10 Copilot | Ausente | O assistente existente só cria rascunho de projeto (contratante). |
| 4.11 Gamificação | Parcial | XP, níveis, medalhas, missões, desafios existem. Faltam conquistas, histórico visível, ranking. |
| 4.12 Financeiro | Ausente | |
| 4.13 Comunidade | Ausente | |
| 4.14 Mensagens | Parcial | Igual a 3.9. |
| 4.15 Configurações | Parcial | Igual a 3.12. |

### Área da Equipe (visão dentro da conta `developer`)
| Seção | Estado | Observação |
|---|---|---|
| 5.1 Dashboard | Ausente | |
| 5.2 Perfil público | Ausente | `teams` só tem `name` e `leader_id`. |
| 5.3 Membros | Parcial | Convidar, sair, remover. Faltam funções, permissões, solicitações de entrada, disponibilidade. |
| 5.4 Projetos da equipe | Parcial | Proposta e contratação de equipe existem. Sem as categorias da spec. |
| 5.5 Team Builder (IA) | Ausente | |
| 5.6 Workspace | Parcial | Quadro de tarefas do contrato de equipe em `/contratacoes/[id]` (D-106). Sem chat, arquivos, calendário. |
| 5.7 Financeiro | Ausente | |
| 5.8 Reputação | Parcial | Nota coletiva da equipe (D-110, issue #13): média das notas das contratações de equipe concluídas, no perfil da equipe; separada da individual e sem ranking. Faltam prazo, qualidade e comunicação (a avaliação é uma nota única). |
| 5.9 Configurações | Ausente | |

Já concluídos e reaproveitáveis: autenticação e papéis, projetos com moderação, propostas, contratações, equipes e convites, chat 1:1, comentários, denúncias e moderação, avaliações, gamificação, tags de habilidades, assistente de rascunho (multi-provedor) e auditoria.

## 2. Conflitos com decisões vigentes

Cada linha vira uma decisão proposta na seção 4. Enquanto não for aprovada, vale a decisão antiga.

| Tema | Decisão vigente | Spec nova |
|---|---|---|
| Perfil público de empresa | D-28, D-35: `client` nunca público; nome só a logados | Perfil público com capa, avaliações e verificação |
| Equipes públicas | Equipe visível só a membros, convidados e donos de projeto com proposta | Todas as equipes públicas e buscáveis |
| Marketplace de programadores | D-78: lista só para logados; D-79: busca de equipe só pela liderança | Empresa busca, favorita e convida |
| Pagamentos | D-08: sem pagamentos no lançamento | Financeiro com marcos, recibos e provedor |
| Proposta | D-26: só mensagem, sem edição | Valor, prazo, nova proposta |
| Níveis de habilidade | D-74: sem nível, sem verificação | Nível declarado ou verificado |
| Ranking | D-66: sem ranking por XP | Ranking |
| Avaliação | D-58: uma nota, sem edição | 6 critérios, contestação |
| Chat | D-52: só em torno de proposta; D-54: sem tempo real | Conversas livres, grupo, arquivos |
| Projeto | D-30, D-34: faixa em R$, sem habilidades | Etapas, requisitos técnicos, tecnologias |
| Conclusão | D-37: confirmação das duas partes | Entregas e aprovações |
| Tarefas | F-05: pós-lançamento posterior | Tarefas individuais com candidatura |
| Empresa com vários usuários | D-27: uma conta por pessoa | Usuários e permissões internas |
| IA | D-61: só rascunho de projeto | Match, Copilot, Team Builder, Guardian |

## 3. Pontos que a especificação não define (bloqueiam código)

Não invento comportamento. Precisam de resposta antes de cada módulo:

1. ~~**Novadev Match, Guardian** e "cinco módulos de IA"~~ — **resolvido por D-101 a D-104** (2026-12-15): Match e Team Builder por regra determinística (sem LLM); Copilot generaliza o assistente existente (D-61 a D-64); Guardian, nesta decisão, só no escopo de moderação (workspace de equipe fica para quando a seção 5.6 existir). Dados lidos e nunca lidos de cada um estão em `DECISIONS.md`. Falta ainda detalhar a spec própria de cada módulo antes do código (item 2 da seção 7).
2. **Pagamentos:** provedor, modelo (escrow ou direto), taxas, obrigações legais (D-08, D-15). Sem isso, a Fase 9 só pode ser registro de contratos e marcos **informativos**, nunca "pago".
3. **Verificação** de empresa e de profissional: critério, quem aprova, documentos (D-13 deixa documentos para depois).
4. **Empresa:** CNPJ obrigatório? Conta de empresa e de pessoa física coexistem no `client`?
5. ~~**Tarefas:** uma tarefa tem contratação própria, ou é parte da contratação do projeto?~~ — **resolvido por D-106** (2026-12-15, issue #12): pertence a um contrato já ativo, sem candidatura própria; quem gerencia o contrato atribui direto a um participante já contratado. Implementado (`supabase/migrations/20261219100000_tasks.sql`, quadro em `/contratacoes/[id]/tarefas`).
6. **Comunidade:** moderação de feed, limites, grupos, eventos. Não há nada em decisões anteriores.
7. **Divisão financeira da equipe:** quem a define e como é aceita. Depende do item 2.
8. **Exclusão de conta e retenção (Q18)** já era pendência jurídica; a spec exige "solicitar exclusão".
9. **Storage:** logos, capas, portfólio e arquivos exigem Supabase Storage, políticas e limites. Decisão técnica nova (ADR). Para arquivos e entregas do workspace de contratação (issue #21), requisitos em rascunho: `docs/specs/workspace-entregas-arquivos.md` (Q33 a Q40, nada aprovado ainda).

## 4. Decisões (aprovadas em 2026-12-10)

Numeração a partir de D-83 (D-55 e D-56 seguem reservadas). As decisões antigas afetadas estão marcadas como "substituída em parte" em `DECISIONS.md`.

| ID proposto | Proposta | Substitui |
|---|---|---|
| D-83 | Esta especificação é a referência de produto das três áreas; conflitos com decisões antigas são resolvidos por D-84 a D-95. | G-01 (parcial) |
| D-84 | Área da Equipe é uma visão da conta `developer`; não há conta de equipe. | nenhuma (confirma D-02, D-03) |
| D-85 | Empresa tem perfil público opcional (campos públicos escolhidos por ela). Dados dos responsáveis nunca públicos. | D-28 (parte do `client`), D-35 |
| D-86 | Toda equipe tem perfil público com nome, descrição, especialidades, tecnologias e disponibilidade. Integrantes só aparecem se autorizarem. Informação financeira e interna nunca é pública. | restrição atual de leitura de `teams` |
| D-87 | Empresas logadas buscam programadores e equipes com os filtros da spec; visitantes não. Convite à equipe continua só da liderança. | D-78 (parte), D-79 (parte) |
| D-88 | Proposta ganha valor e prazo estimado (opcionais ou obrigatórios, a definir). Continua sem edição; nova proposta substitui a anterior. | D-26 |
| D-89 | Habilidades do perfil ganham nível **autodeclarado**. Nível "verificado" só existe quando houver mecanismo real de verificação; até lá a interface não o oferece. | D-74 |
| D-90 | Avaliação mantém nota geral de 1 a 5 e passa a registrar os 6 critérios da spec. Janela de 14 dias e publicação simultânea continuam. | D-58 (parte) |
| D-91 | Chat: conversa livre entre usuários com vínculo (proposta, contratação ou equipe) e chat de projeto contratado; anexos via Storage. Sem tempo real até decisão própria. | D-52 (parte), D-54 |
| D-92 | Projeto ganha campos adicionais (problema, objetivo, público, categoria, prazo, prioridade, requisitos técnicos) e tags de tecnologia do catálogo `skills`. Revisão prévia de moderador continua. | D-34 |
| D-93 | Tarefas pertencem a um projeto contratado; candidatura a tarefa só existe se o item 5 da seção 3 for aprovado. Entregas e aprovações complementam a confirmação das duas partes. | F-05 (antecipa), D-37 (complementa) |
| D-94 | Ranking, se existir, é opcional por usuário, nunca por XP bruto e nunca para quem não aderiu. | D-66 (parte) |
| D-95 | **Financeiro e pagamentos não são implementados agora.** No máximo uma página de exemplo, rotulada "Exemplo", sem dados no banco e sem simular transação real. | D-08 mantida |

Aprovadas em 2026-12-15, resposta ao item 1 da seção 3:

| ID proposto | Proposta | Substitui |
|---|---|---|
| D-101 | Novadev Match: sugere developers/equipes compatíveis a um projeto (e o inverso), por regra determinística de tags em comum, sem LLM. | D-61 (parte, amplia o escopo de IA) |
| D-102 | Copilot: generaliza o assistente de IA (D-61 a D-64) para rascunho de mensagem de proposta e de bio de perfil, com as mesmas garantias. | nenhuma (estende D-61 a D-64) |
| D-103 | Team Builder: sugestão de developers para a liderança convidar, mesmo motor do Match, restrito à liderança (D-79). | nenhuma |
| D-104 | Guardian: só escopo de moderação por ora; agrupa denúncias e sinaliza prioridade; nunca lê chat sem denúncia aberta nem decide sozinho. | nenhuma (complementa D-51, D-53, D-100) |
| D-105 | Recomendações de equipes (3.7 e 5.1, issue #14): estende o Match (D-101) às equipes nos dois sentidos, usando só o campo `tecnologias` curado do perfil público da equipe (D-86), nunca a tag bruta de integrante que não autorizou aparecer. | nenhuma (precisa D-101) |
| D-106 | Tarefas (issue #12): pertencem a um contrato já ativo, sem candidatura própria; quem gerencia o contrato (contratante, ou do lado do desenvolvedor o individual ou a liderança) atribui direto a um participante já contratado. | item 5 da seção 3 |
| D-108 | Filtros de Explorar projetos (issue #20): projeto ganha tags de tecnologia (máx. 10), prazo e nível desejado (reaproveita os 4 níveis de D-89/D-74), antecipando só esses três campos de D-92. "Perguntas" é coberta pelos comentários já existentes (D-50), sem campo novo. Favoritar passa a aceitar projeto (developer favorita). | antecipa parte de D-92 |

## 5. Ordem recomendada (mapa por fase da spec)

Cada fase abaixo começa com plano, arquivos e dependências, como a especificação exige, e só avança após aprovação.

| Fase | Conteúdo | Situação | Próximo passo |
|---|---|---|---|
| 1 Estrutura, navegação | Layout por papel, menu lateral, mobile, loading | Parcial | Navegação por papel e `loading.tsx` (sem decisão nova) |
| 2 Autenticação | Cadastro e papel | Concluída | Configurações de conta e exclusão (depende do item 8) |
| 3 Perfis | Empresa, programador, equipe | Parcial | Storage (ADR) e depois campos de perfil (D-85, D-86) |
| 4 Dashboards | Um por área | Ausente | Depois de 3 e 5, só com dados reais |
| 5 Projetos, tarefas, propostas | Etapas, tarefas, valor/prazo | Parcial | D-88, D-92, D-93 |
| 6 Equipes | Funções, permissões, perfil público, busca | Parcial | D-86, D-87 |
| 7 Workspace e mensagens | Kanban, arquivos, calendário, notificações | Parcial | Quadro de tarefas feito (D-106); entregas e arquivos com requisitos em rascunho (issue #21, Q33 a Q40, `docs/specs/workspace-entregas-arquivos.md`); faltam chat de equipe (D-91, implementação) e calendário |
| 8 Novadev AI | Match, Copilot, Team Builder, Guardian | Parcial | Escopo definido (D-101 a D-104); detalhar spec própria de cada módulo antes do código |
| 9 Financeiro | Contratos, marcos, pagamentos | Ausente | **Adiada** (D-95): só exemplo rotulado, sem implementação |
| 10 Portfólio, reputação, comunidade | | Parcial | Portfólio primeiro (Storage); comunidade depende do item 6 |
| 11 Admin e segurança | Rate limit, testes, publicação | Parcial | Rate limit antes do beta aberto |

## 6. Regras de qualidade mantidas

- Autorização no servidor e RLS em toda tabela nova; nenhuma migration aplicada é editada.
- Zod no servidor; estados de loading, vazio, erro e sucesso.
- Sem botão decorativo e sem dado fictício; funcionalidade só é "concluída" com banco, RLS e teste.
- A IA recomenda e nunca contrata, adiciona pessoas ou escreve sem confirmação explícita (D-62 mantida).
- Dependência não configurada (Storage, provedor de pagamento, chave de IA) é declarada na spec do módulo.

## 7. Aprovação necessária

1. ~~Aprovar D-83 a D-95~~ (feito).
2. Responder os itens 1 a 9 da seção 3 relevantes para o próximo módulo.
3. Escolher a primeira fase a detalhar (recomendação: 1, navegação e loading, por não depender de decisão, e em seguida Storage e perfis).
