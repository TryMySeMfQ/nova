# Registro de decisões aprovadas

**Finalidade:** histórico das decisões de produto aprovadas, com data e rastreabilidade.
**O que este arquivo não é:** não é uma especificação. A referência principal dos requisitos de produto é o PRD (`docs/product/PRD.md`). Em caso de divergência entre este registro e o PRD, a divergência deve ser corrigida, nunca resolvida em silêncio.

Questões ainda **não** decididas ficam em `docs/requirements/BUSINESS-RULES.md`, no apêndice "Questões em aberto".

Data de aprovação de todas as decisões abaixo: **2026-11-26**.

## Decisões de produto (D-01 a D-20)

| ID | Decisão | Documentos afetados |
|---|---|---|
| D-01 | Idade mínima: 18 anos ou mais. | BUSINESS-RULES, SECURITY, ROADMAP |
| D-02 | Cada conta tem somente um papel: `developer` ou `client`. | BUSINESS-RULES, AUTHORIZATION, DATABASE, CLAUDE.md |
| D-03 | Desenvolvedores podem criar equipes, convidar integrantes e enviar propostas em nome delas. | BUSINESS-RULES, AUTHORIZATION, DATABASE |
| D-04 | Projetos podem aceitar contratação individual ou de equipes, respeitando a modalidade publicada. | BUSINESS-RULES, DATABASE |
| D-05 | Projetos individuais podem aceitar várias propostas individuais. | BUSINESS-RULES, DATABASE |
| D-06 | Perfis de desenvolvedores são públicos por padrão, com controles de privacidade. | BUSINESS-RULES, AUTHORIZATION, DATABASE, SECURITY |
| D-07 | A Nova terá chat privado, chat em grupo e comentários nos projetos. | BUSINESS-RULES, ARCHITECTURE, AUTHORIZATION, DATABASE, SECURITY |
| D-08 | A Nova não processa pagamentos no lançamento. | BUSINESS-RULES, SECURITY, ROADMAP |
| D-09 | Haverá avaliações bilaterais, vinculadas a contratações concluídas, incluindo avaliações de equipes e integrantes. | BUSINESS-RULES, AUTHORIZATION, DATABASE |
| D-10 | A gamificação inclui XP, níveis, medalhas, conquistas, desafios e missões. | BUSINESS-RULES, ARCHITECTURE, DATABASE, ROADMAP |
| D-11 | Haverá denúncias e moderação desde o lançamento. | BUSINESS-RULES, AUTHORIZATION, DATABASE, SECURITY, ROADMAP |
| D-12 | A autenticação deve prever e-mail/senha, Google, GitHub, verificação de e-mail e 2FA. | BUSINESS-RULES, SECURITY, ARCHITECTURE |
| D-13 | A verificação de identidade começa por e-mail e telefone; documentos ficam para etapa posterior. | BUSINESS-RULES, SECURITY |
| D-14 | A administração terá painel completo, com permissões distintas para administradores e moderadores. | BUSINESS-RULES, AUTHORIZATION, DATABASE, SECURITY |
| D-15 | A plataforma é gratuita no lançamento. | BUSINESS-RULES, ROADMAP |
| D-16 | O beta é aberto: cadastro permitido a qualquer pessoa que cumpra os requisitos. | BUSINESS-RULES, SECURITY, ROADMAP |
| D-17 | O produto é um site responsivo, sem aplicativo nativo ou PWA no lançamento. | NON-FUNCTIONAL, ROADMAP |
| D-18 | O idioma inicial é português brasileiro. | NON-FUNCTIONAL |
| D-19 | Acessibilidade WCAG 2.2 AA é meta de desenvolvimento. | NON-FUNCTIONAL, DESIGN-SYSTEM |
| D-20 | A identidade visual segue a direção profissional, jovem e moderna definida no PRD. | DESIGN-SYSTEM |

## Decisões posteriores (D-21 a D-95)

| ID | Decisão | Data | Documentos afetados |
|---|---|---|---|
| D-21 | Variantes acessíveis das cores (resolve Q17): botão roxo com texto `#FFFFFF`; texto Navy sobre botão azul; `#8B73FF` para roxo usado como texto sobre fundo escuro. Demais cores da marca inalteradas. | 2026-11-26 | DESIGN-SYSTEM |
| D-22 | A aplicação Next.js é criada na própria pasta do projeto (resolve Q16). | 2026-11-26 | SETUP-WINDOWS, ADR 0001 |
| D-23 | Todo projeto é **remunerado**: não existem projetos voluntários (resolve Q2). A Nova continua sem processar pagamentos (D-08); o acordo financeiro é externo. | 2026-11-26 | BUSINESS-RULES, specs/projects-proposals |
| D-24 | Projeto individual tem **1 vaga por padrão, ajustável de 1 a 10**; vagas e propostas recebidas são conceitos separados (resolve Q3 para projetos individuais; projetos de equipe seguem em aberto). | 2026-11-26 | BUSINESS-RULES, specs/projects-proposals |
| D-25 | Um projeto só se torna público depois de **revisão prévia por moderador** (resolve Q19). Consequência: a fundação mínima de staff (moderador, 2FA, fila de revisão) vem **antes** da publicação de projetos. | 2026-11-26 | BUSINESS-RULES, ROADMAP, specs/projects-proposals |
| D-26 | Proposta (nesta fase) é **somente uma mensagem**, **sem edição** posterior; o proponente pode retirá-la (resolve parte de Q20: sem prazo, valor, contraproposta ou edição). **(substituída em parte por D-88, 2026-12-10)** | 2026-11-26 | BUSINESS-RULES, specs/projects-proposals |
| D-27 | Uma conta por pessoa; o papel é escolhido no cadastro e não pode ser alterado pelo usuário. Telefone não é obrigatório; só e-mail confirmado (resolve Q1 e Q12). | 2026-11-27 | specs/identity |
| D-28 | Perfil de desenvolvedor público por padrão, com controle público ou privado; perfil de contratante nunca é público; páginas de perfil não indexadas (resolve Q6). **(substituída em parte por D-85, 2026-12-10)** | 2026-11-27 | specs/identity |
| D-29 | Cadastro registra a declaração de 18 anos e o aceite dos termos (data e versão). A idade continua autodeclarada: a pendência jurídica permanece (G-03). Resolve Q11 quanto à abordagem. | 2026-11-27 | specs/identity, SECURITY |
| D-30 | A remuneração do projeto é uma faixa em R$ (mínimo e máximo), obrigatória e visível; observação de pagamento opcional (resolve Q22). | 2026-11-27 | specs/projects-proposals |
| D-31 | Rejeição na revisão exige motivo; o projeto volta editável e pode ser reenviado. Editar título, descrição ou remuneração de projeto publicado exige nova revisão (resolve Q23). | 2026-11-27 | specs/projects-proposals |
| D-32 | Uma proposta ativa por desenvolvedor e projeto; depois de retirar, pode enviar nova (resolve Q24). | 2026-11-27 | specs/projects-proposals |
| D-33 | O primeiro administrador é criado por SQL fora da aplicação; moderadores são concedidos por administrador; 2FA por aplicativo autenticador (TOTP) (resolve Q25). | 2026-11-27 | specs/projects-proposals |
| D-34 | Projetos não têm habilidades exigidas por enquanto (resolve Q26). **(substituída em parte por D-92, 2026-12-10)** | 2026-11-27 | specs/projects-proposals |
| D-35 | Listagem pública: busca em português, filtro por remuneração, mais recentes primeiro; nome do contratante só para usuários logados (resolve Q27). **(substituída em parte por D-85, 2026-12-10)** | 2026-11-27 | specs/projects-proposals |
| D-36 | Contratação registra um instantâneo imutável das condições (projeto e mensagem da proposta) ao aceitar; condições novas ficam fora da Fase 3 (resolve Q4 e Q28). | 2026-12-01 | specs/contracting |
| D-37 | Conclusão por confirmação de ambas as partes; sem processo de disputa (resolve Q5). | 2026-12-01 | specs/contracting |
| D-38 | `shortlisted` (pré-selecionada) entra na Fase 3; rejeitar não exige motivo (resolve Q29). | 2026-12-01 | specs/contracting |
| D-39 | Ao esgotar as vagas, as propostas pendentes e pré-selecionadas passam a `rejected` (resolve Q30). | 2026-12-01 | specs/contracting |
| D-40 | Qualquer parte cancela contratação ativa, com motivo obrigatório (10+ caracteres), auditado (resolve Q31). | 2026-12-01 | specs/contracting |
| D-41 | Vaga liberada por cancelamento não reabre projeto já `in_progress` (resolve Q32). Em projeto ainda `published`, a vaga volta a contar. | 2026-12-01 | specs/contracting |
| D-42 | Projeto com contratação ativa não pode ser editado nem cancelado; pode ser fechado para novas propostas. | 2026-12-01 | specs/contracting |
| D-43 | Uma proposta aceita ou pré-selecionada continua contando como ativa: o desenvolvedor não pode propor de novo ao mesmo projeto. | 2026-12-01 | specs/contracting |
| D-44 | Equipe: criada por um desenvolvedor (liderança), com até 10 integrantes; uma pessoa pode estar em várias equipes (resolve Q7). | 2026-12-02 | specs/teams-moderation-chat |
| D-45 | Convite por e-mail a quem já tem conta de desenvolvedor, válido por 7 dias; a resposta nunca revela se o e-mail tem conta (resolve Q7). | 2026-12-02 | specs/teams-moderation-chat |
| D-46 | Todo projeto é `individual` ou `team`, escolhido antes de publicar; propostas individuais só em projetos individuais e de equipe só em projetos de equipe (resolve Q3). | 2026-12-02 | specs/teams-moderation-chat |
| D-47 | Só a liderança envia proposta em nome da equipe; vagas de projeto de equipe seguem D-24 (1 a 10) (resolve Q3). | 2026-12-02 | specs/teams-moderation-chat |
| D-48 | Aceitar proposta de equipe contrata todos os integrantes naquele momento; mudanças depois não alteram a contratação; a liderança confirma a conclusão e cancela pela equipe (resolve Q7). | 2026-12-02 | specs/teams-moderation-chat |
| D-49 | Denúncias sobre perfil, projeto, proposta, comentário e mensagem; uma denúncia aberta por denunciante e alvo; no máximo 20 abertas por pessoa; não é possível denunciar a si mesmo (resolve Q13). | 2026-12-02 | specs/teams-moderation-chat |
| D-50 | Comentários: usuários logados leem e escrevem em projetos publicados, de 1 a 1000 caracteres, no máximo 5 por minuto; o autor apaga o próprio (resolve Q8). | 2026-12-02 | specs/teams-moderation-chat |
| D-51 | Staff com 2FA encerra denúncia com nota de 10+ caracteres e uma ação (arquivar, resolver, ocultar comentário, retirar projeto do ar, exceto com contratação ativa); tudo auditado (resolve Q13). | 2026-12-02 | specs/teams-moderation-chat |
| D-52 | Chat 1:1 só existe em torno de uma proposta, entre o contratante e o autor (a liderança, no caso de equipe); mensagens de 1 a 2000 caracteres, no máximo 20 por minuto; encerra quando a proposta deixa de estar ativa (resolve Q8). **(substituída em parte por D-91, 2026-12-10)** | 2026-12-02 | specs/teams-moderation-chat |
| D-53 | Moderador só lê uma conversa por meio de denúncia aberta sobre uma de suas mensagens, e cada leitura é auditada (resolve Q8). | 2026-12-02 | specs/teams-moderation-chat |
| D-54 | Sem tempo real nem notificações no beta: o conteúdo atualiza ao abrir ou recarregar a página (notificações seguem pós-lançamento, F-06). **(substituída em parte por D-91, 2026-12-10)** | 2026-12-02 | specs/teams-moderation-chat |
| D-57 | Avaliações: só depois de a contratação estar `completed`; o contratante avalia cada desenvolvedor contratado e cada desenvolvedor contratado avalia o contratante; integrantes de uma equipe não avaliam uns aos outros; sem autoavaliação (resolve Q10 e a parte de equipes de Q7). | 2026-12-02 | specs/reviews-notifications |
| D-58 | Nota de 1 a 5 estrelas e comentário opcional de até 1000 caracteres; uma avaliação por pessoa avaliada em cada contratação; não pode ser editada (resolve Q10). **(substituída em parte por D-90, 2026-12-10)** | 2026-12-02 | specs/reviews-notifications |
| D-59 | Janela de 14 dias após a conclusão. A avaliação fica privada para o autor até a outra parte também avaliar ou a janela terminar, para evitar retaliação; sem resposta pública (resolve Q10). | 2026-12-02 | specs/reviews-notifications |
| D-60 | Avaliações publicadas aparecem no perfil público do desenvolvedor, com média e quantidade; a pessoa avaliada pode denunciar, e a moderação pode ocultar (resolve Q10). | 2026-12-02 | specs/reviews-notifications |
| D-61 | Assistente Nova (IA): ajuda contratantes autenticados a transformar uma ideia em rascunho de projeto. A IA só conversa e sugere; o cliente decide e publica. A criação manual continua existindo. | 2026-12-02 | specs/ai-assistant |
| D-62 | Nenhuma escrita sem confirmação explícita: o salvamento só é executado pelo backend, com um token emitido pelo servidor, vinculado ao usuário, aos dados e de uso único. Salvar cria só um rascunho; publicar segue o fluxo normal e a revisão da moderação (D-25). O modelo só tem tools de leitura. | 2026-12-02 | specs/ai-assistant |
| D-63 | O assistente usa a sessão do usuário (RLS) e nunca a chave de serviço; é limitado a 5 iterações, 60 000 tokens e 45 s por execução, e a 10 turnos a cada 10 minutos por pessoa. | 2026-12-02 | specs/ai-assistant |
| D-64 | A Nova passa a ter um catálogo de habilidades (`skills`, curado pela equipe, leitura pública). O provedor de LLM é a Anthropic, com modelo configurável (`AI_MODEL`, padrão `claude-opus-5-5`); a chamada é só no backend. | 2026-12-02 | specs/ai-assistant |
| D-65 | Gamificação (resolve Q9): XP só por fatos verificados no banco (perfil completo, primeira proposta, proposta aceita, contratação concluída, avaliação 4 ou 5 recebida e publicada, entrada em equipe), com os valores e limites de `specs/gamification.md` seção 12.1; a avaliação que pontua é a **recebida**. | 2026-12-07 | specs/gamification, ADR 0007 |
| D-66 | Seis níveis privados (Iniciante 0, Explorador 100, Construtor 250, Colaborador 500, Especialista 1000, Referência 2000), calculados do XP total. XP e nível não aparecem no perfil público; não há ranking por XP. **(substituída em parte por D-94, 2026-12-10)** | 2026-12-07 | specs/gamification, ADR 0007 |
| D-67 | Dez medalhas iniciais por regra automática, sem depender de volume de cliques, mensagens ou propostas. A pessoa escolhe quais medalhas mostrar no perfil público (padrão: nenhuma). Só `developer` acumula XP e medalhas nesta fase. | 2026-12-07 | specs/gamification, ADR 0007 |
| D-68 | Missões sem prazo guiam os primeiros passos e concedem só a medalha correspondente (sem XP extra). Desafios com prazo entram no primeiro lançamento: criados e encerrados só por administrador (2FA), com condição de tipo fixo, meta numérica, XP bônus de no máximo 100 e uma recompensa por pessoa por desafio. | 2026-12-07 | specs/gamification, ADR 0007 |
| D-69 | Antiabuso: nenhum papel da API escreve em tabelas de gamificação; eventos têm chave única e são derivados de fatos por funções internas; fato que deixa de valer (avaliação oculta, contratação não concluída) estorna o XP; administrador pode estornar um evento ou congelar uma conta, sempre com motivo e auditoria. | 2026-12-07 | specs/gamification, ADR 0007 |
| D-70 | "Perfil completo" = bio com 20 ou mais caracteres **e** perfil público ativado, porque o perfil ainda não tem habilidades por pessoa (a seção 12 previa 3 habilidades; ajuste forçado por fato do esquema). Quando existirem habilidades no perfil, a regra pode ser ampliada por nova decisão. | 2026-12-07 | specs/gamification, ADR 0007 |
| D-71 | O assistente de IA aceita mais de um provedor, em ordem de preferência (`AI_PROVIDERS`, padrão `anthropic`; hoje Anthropic e Google Gemini). Se um falhar por cota, limite, credencial, modelo inexistente ou indisponibilidade, o próximo responde à mesma requisição; o provedor que falhou descansa por 30 s a 5 min. Erros do nosso próprio pedido e o prazo estourado não são repetidos. Gemini via `fetch`, sem nova dependência; sem modelo padrão (configurado em `GEMINI_MODEL`). | 2026-12-07 | specs/ai-assistant, ADR 0006 |
| D-72 | O Groq passa a ser um provedor do assistente (`groq` em `AI_PROVIDERS`), por um adaptador para o formato OpenAI de chat com tools (reutilizável por outros provedores compatíveis). Sem modelo padrão (`GROQ_MODEL`, que precisa aceitar tools). A Anthropic continua suportada, mas deixa de ser necessária: a configuração recomendada sem custo é `gemini,groq`. | 2026-12-07 | specs/ai-assistant, ADR 0006 |
| D-73 | Tags de habilidades: as tags são as habilidades do catálogo `skills` (D-64), curado só pela equipe da Nova. Não há tags livres criadas por usuários. Só contas `developer` têm tags. | 2026-12-09 | specs/skills-tags, ADR 0008 |
| D-74 | As tags não têm nível de proficiência: indicam apenas que a pessoa trabalha com a tecnologia. A Nova não verifica competências. **(substituída em parte por D-89, 2026-12-10)** | 2026-12-09 | specs/skills-tags, ADR 0008 |
| D-75 | Escopo da primeira entrega de tags: tags no perfil, filtro de desenvolvedores e busca por tags para convidar à equipe. Tags em projetos e sugestão automática ficam para depois; a D-34 continua valendo. A D-70 não é alterada por esta decisão. | 2026-12-09 | specs/skills-tags, ADR 0008 |
| D-76 | Cada perfil de desenvolvedor pode ter no máximo 15 tags. | 2026-12-09 | specs/skills-tags, ADR 0008 |
| D-77 | Filtro com várias tags exige **todas** as tags escolhidas (E). | 2026-12-09 | specs/skills-tags |
| D-78 | A listagem `/desenvolvedores` é visível só para usuários logados; o perfil individual público segue como está (D-06). **(substituída em parte por D-87, 2026-12-10)** | 2026-12-09 | specs/skills-tags |
| D-79 | A busca por tags para montar equipe é usada só pela liderança da equipe, dentro da tela da equipe. **(substituída em parte por D-87, 2026-12-10)** | 2026-12-09 | specs/skills-tags |
| D-80 | Ordem dos resultados: entrada mais recente na plataforma primeiro; sem ranking por XP (D-66). | 2026-12-09 | specs/skills-tags |
| D-81 | A regra de "perfil completo" (D-70) **não muda** com as tags; ampliá-la exige decisão própria e regra de transição para não estornar XP. | 2026-12-09 | specs/skills-tags, ADR 0007, ADR 0008 |
| D-82 | Novas habilidades entram no catálogo por migration; administração do catálogo por tela fica para depois. | 2026-12-09 | specs/skills-tags |
| D-83 | A especificação das áreas Empresa, Programador e Equipe (`docs/specs/novadev-areas.md`) é a referência de produto dessas áreas; conflitos com decisões antigas são resolvidos por D-84 a D-95. | 2026-12-10 | specs/novadev-areas |
| D-84 | Área da Equipe é uma visão da conta `developer`; não existe conta de equipe (confirma D-02 e D-03). | 2026-12-10 | specs/novadev-areas |
| D-85 | Empresa tem perfil público opcional, com campos públicos escolhidos por ela; dados dos responsáveis nunca são públicos. | 2026-12-10 | specs/novadev-areas |
| D-86 | Toda equipe tem perfil público (nome, descrição, especialidades, tecnologias, disponibilidade); integrantes só aparecem se autorizarem; informação financeira e interna nunca é pública. | 2026-12-10 | specs/novadev-areas |
| D-87 | Empresas logadas buscam programadores e equipes com os filtros da spec; visitantes não; convite à equipe continua só da liderança. | 2026-12-10 | specs/novadev-areas |
| D-88 | Proposta ganha valor e prazo estimado; continua sem edição; nova proposta substitui a anterior. Campos obrigatórios ou opcionais: a definir na spec do módulo. | 2026-12-10 | specs/novadev-areas |
| D-89 | Habilidades do perfil ganham nível autodeclarado; "verificado" só existe com mecanismo real de verificação. | 2026-12-10 | specs/novadev-areas |
| D-90 | Avaliação mantém a nota geral de 1 a 5 e registra os 6 critérios da spec; janela de 14 dias e publicação simultânea continuam. | 2026-12-10 | specs/novadev-areas |
| D-91 | Chat: conversa entre usuários com vínculo (proposta, contratação ou equipe) e chat de projeto contratado; anexos via Storage; tempo real só por decisão própria. | 2026-12-10 | specs/novadev-areas |
| D-92 | Projeto ganha problema, objetivo, público, categoria, prazo, prioridade, requisitos técnicos e tags de tecnologia do catálogo `skills`; revisão prévia de moderador continua. | 2026-12-10 | specs/novadev-areas |
| D-93 | Tarefas pertencem a um projeto contratado; candidatura a tarefa depende de decisão própria; entregas e aprovações complementam a confirmação das duas partes (D-37). | 2026-12-10 | specs/novadev-areas |
| D-94 | Ranking, se existir, é opcional por usuário, nunca por XP bruto e nunca para quem não aderiu. | 2026-12-10 | specs/novadev-areas |
| D-95 | **Financeiro e pagamentos não são implementados agora.** No máximo uma página de exemplo, claramente rotulada "Exemplo", sem dados no banco e sem simular transação real. D-08 mantida. Implementação real depende de ADR, provedor e parecer jurídico. | 2026-12-10 | specs/novadev-areas |
| D-96 | Imagens enviadas (foto, logo, capa) passam por **prévia de moderador**: só ficam públicas depois de aprovadas (ADR 0009, ponto 1). | 2026-12-11 | adr/0009-image-storage |
| D-97 | Foto real do programador é **opcional**, só aparece com o perfil público e some quando o perfil volta a ser privado; sem foto vale o avatar por cor e moldura (ADR 0009, ponto 2). | 2026-12-11 | adr/0009-image-storage |
| D-98 | Uma imagem por finalidade e dono; enviar outra substitui a anterior e volta a pedir aprovação; sem verificação automática por serviço externo (ADR 0009, pontos 3 e 4). | 2026-12-11 | adr/0009-image-storage |
| D-99 | Direção visual C ("vivo e gráfico"): tema **claro** como padrão, com dois registros: *vitrine* (home e páginas públicas: bordas de tinta, sombra dura, destaque limão `#C6F432`) e *trabalho* (chat, propostas, moderação, perfil: calmo, sem sombra dura). Substitui o tema escuro como direção principal; o tema escuro fica para depois. Aprovada na conversa de redesign. A logo é uma adaptação **provisória** do símbolo atual. | 2026-12-11 | DESIGN-SYSTEM |
| D-100 | Medidas de staff (orientação, advertência, restrição temporária, suspensão temporária, encaminhamento ao administrador): moderador aplica as três primeiras; só administrador aplica restrição e suspensão. Primeira versão só registra, mostra ao afetado e aceita contestação em texto — **não bloqueia nada de verdade** ainda (enforcement é decisão futura separada). Auditoria continua só para administrador (não alterada). | 2026-12-12 | specs/staff-measures |
| D-101 | **Novadev Match:** sugere desenvolvedores e equipes compatíveis a um projeto, e projetos compatíveis a um desenvolvedor, por **regra determinística** de tags/categoria em comum (sem LLM), ordenado por nº de tags em comum e depois mais recente primeiro (D-80). Lê tags e perfil público do projeto e do developer/equipe (D-73, D-86, D-92) e disponibilidade declarada; nunca lê financeiro, mensagens, denúncias ou medidas de staff. Só sugere; não contrata nem decide (D-62). | 2026-12-15 | specs/novadev-areas |
| D-102 | **Copilot:** generaliza o assistente de IA (D-61 a D-64, D-71, D-72) para também preparar rascunho de mensagem de proposta e de bio de perfil, com as mesmas garantias (tool só leitura, confirmação por token do servidor); nunca envia, publica nem contrata sozinho. | 2026-12-15 | specs/novadev-areas, specs/ai-assistant |
| D-103 | **Team Builder:** na tela de equipe, a liderança informa tags necessárias e recebe sugestão de desenvolvedores para convidar, pelo mesmo motor de regra do Match (sem LLM), restrito à liderança (D-79). Só sugere; o convite segue o fluxo normal (D-45) e a decisão continua da liderança. | 2026-12-15 | specs/novadev-areas |
| D-104 | **Guardian:** nesta decisão, escopo só de moderação; acompanhamento de workspace de equipe fica fora até a seção 5.6 existir. Nunca lê conteúdo de chat ou mensagem sem denúncia aberta (mantém D-53); lê só denúncias abertas e medidas já aplicadas à mesma conta (metadado que a staff já vê, D-100). Agrupa padrão (ex.: mesmo alvo com várias denúncias em poucos dias) e sinaliza prioridade na fila de moderação; nunca arquiva, resolve ou aplica medida sozinho (mantém D-51, D-100). | 2026-12-15 | specs/novadev-areas |
| D-105 | **Recomendações de equipes** (estende D-101 ao caso de equipes): em "Encontrar equipes" (empresa, 3.7), projeto → equipes com tecnologias em comum; no dashboard da equipe ("Minhas equipes", 5.1), equipe → projetos compatíveis; mesmo motor e ordenação do Match (nº de tags em comum, depois mais recente, D-80). Critério usa só o campo `tecnologias` **curado do perfil público da equipe** (D-86), nunca a união bruta das tags dos integrantes (quem não autoriza aparecer, D-86, não entra no cálculo). Só sugere; empresa decide convidar, equipe decide propor (D-62). | 2026-12-15 | specs/novadev-areas |
| D-106 | **Tarefas** (issue #12, item 5 da seção 3): uma tarefa pertence a um **contrato já ativo** (individual ou de equipe), nunca tem contratação/candidatura própria. Quem gerencia o contrato — o contratante, ou do lado do desenvolvedor o profissional individual ou a liderança da equipe (mesma regra de D-37/D-48, via `is_contract_developer_side`) — cria a tarefa e atribui direto a um participante já contratado; nunca a quem está fora do contrato. O responsável (ou quem gerencia) move a tarefa entre os estados; só quem gerencia edita ou exclui. Fecha o item 5 da seção 3; Guardian no workspace continua fora (D-104), e arquivos/Storage e chat de equipe seguem sem decisão própria. | 2026-12-15 | specs/novadev-areas |
| D-107 | **Exceção visual pontual (D-99):** só a tela do quadro de tarefas (`/contratacoes/[id]/tarefas`) usa um visual à mão, tipo Excalidraw (bordas sketchy via `roughjs`, fonte manuscrita, arrastar e soltar com `@dnd-kit`), por pedido explícito do responsável do produto em conversa. Não é uma nova direção: o resto do registro "trabalho" continua calmo e sem sombra dura (D-99 mantida). Os botões "Mover para X" continuam como o caminho acessível por teclado; arrastar é um atalho por ponteiro. | 2026-12-15 | DESIGN-SYSTEM (exceção registrada, não alterada) |
| D-108 | **Filtros de "Explorar projetos" (issue #20):** projeto ganha três campos opcionais, antecipando parte de D-92 só para o que o filtro precisa — tags de tecnologia do catálogo `skills` (máx. 10, mesmo padrão de D-73), prazo (data) e nível desejado (reaproveita os 4 níveis de D-74: iniciante/júnior/pleno/sênior, sem vocabulário novo). "Perguntas" da especificação é coberta pelos comentários já existentes em projeto (D-50); não vira campo nem filtro novo. Favoritar passa a aceitar projeto (developer favorita; empresa continua favoritando developer/equipe, D-85). | 2026-12-15 | specs/novadev-areas |
| D-111 | **Status intermediários de denúncia e casos urgentes (issue #16):** a denúncia continua `open` → `resolved`/`dismissed` (D-51 inalterada). "Em análise", "Aguardando informações" e "Encaminhada" são um **campo informativo separado** (`triage`; vazio = "Pendente"): não fecham a denúncia, não substituem a decisão final e **não mudam nada que depende de `open`** (uma denúncia aberta por denunciante e alvo, limite de 20, leitura do chat pela moderação, D-53, notificação ao denunciante). Staff com 2FA troca livremente enquanto estiver aberta; cada mudança é auditada; nada é enviado ao denunciante. **Urgente é derivado do motivo, não guardado:** denúncia aberta por "Golpe ou fraude"; sem marcação manual e sem urgência por tempo. **Só visual, sem SLA:** não há prazo nem alerta; o dashboard conta urgentes e cada situação, a fila mostra o status e a etiqueta "Urgente" e lista as urgentes primeiro, depois da mais antiga para a mais recente. **Status: respostas propostas na implementação e confirmadas pela pessoa responsável pela tarefa; aguarda confirmação do responsável do produto.** | 2026-12-15 | specs/teams-moderation-chat, specs/staff-measures |

## Decisões de faseamento (F-01 a F-10)

| ID | Decisão | Documentos afetados |
|---|---|---|
| F-01 | Chat privado 1:1 no beta, com segurança, denúncia e controle de acesso. | ROADMAP, SECURITY, AUTHORIZATION |
| F-02 | Comentários em projetos no beta. | ROADMAP |
| F-03 | Chat em grupo após o lançamento. | ROADMAP |
| F-04 | Moderação e denúncias no beta. | ROADMAP, SECURITY |
| F-05 | Tarefas e progresso no pós-lançamento posterior. | ROADMAP |
| F-06 | Avaliações e notificações no pós-lançamento imediato. | ROADMAP |
| F-07 | Gamificação completa em fase própria. | ROADMAP |
| F-08 | Login com Google e GitHub após o lançamento. | ROADMAP, SECURITY |
| F-09 | 2FA obrigatório para staff no lançamento e opcional para usuários posteriormente. | ROADMAP, SECURITY |
| F-10 | A verificação por telefone não é obrigatória até a Q12 ser resolvida. | BUSINESS-RULES, SECURITY |

## Diretrizes documentais aprovadas (G-01 a G-04)

| ID | Diretriz |
|---|---|
| G-01 | O PRD é a referência principal dos requisitos de produto; DECISIONS.md é apenas histórico. |
| G-02 | A quantidade de vagas de um projeto é tratada separadamente da quantidade de propostas recebidas. |
| G-03 | A verificação de idade autodeclarada é registrada como **limitação e pendência jurídica**, não como comprovação efetiva de idade. |
| G-04 | Nenhum requisito aprovado desaparece da documentação só porque sua implementação foi planejada para fase futura. |

## Como alterar este registro
- Decisões novas entram com novo ID, data e documentos afetados.
- Decisões revertidas não são apagadas: marque como "substituída por D-xx" e mantenha o histórico.
