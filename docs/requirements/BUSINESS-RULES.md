# Regras de negócio

**Referência principal de produto:** `docs/product/PRD.md`. Histórico das decisões: `docs/product/DECISIONS.md`.

Convenções deste documento:
- **(D-xx / F-xx / G-xx):** decisão aprovada, registrada em `DECISIONS.md`.
- **(Qn):** questão ainda **não decidida**, listada no apêndice. Não implementar até aprovação.
- **(rascunho 0.1):** regra herdada do rascunho inicial. Ainda precisa ser confirmada na especificação do módulo.
- Requisito aprovado com implementação em fase posterior continua válido (G-04). A fase está em `docs/roadmap/ROADMAP.md`.

## Contas e papéis
- Um usuário possui uma identidade de autenticação.
- Cada conta tem **somente um papel**: `developer` ou `client` (D-02). Troca de papel e uma pessoa ter duas contas: Q1.
- Idade mínima: **18 anos** (D-01). No lançamento, a idade é **autodeclarada** (D-13): isso é uma limitação conhecida e uma pendência jurídica, **não comprova a idade** (G-03, Q11).
- Nunca confiar em papel enviado pelo navegador; verificar permissões no servidor e no banco.
- Staff: administradores e moderadores, com permissões distintas (D-14). Matriz exata de permissões: Q13.
- Verificação de identidade: começa por **e-mail e telefone**; documentos ficam para etapa posterior (D-13). A verificação por telefone **não é obrigatória** até a Q12 ser resolvida (F-10).

## Autenticação
- Previstos: e-mail/senha, Google, GitHub, verificação de e-mail e 2FA (D-12).
- Lançamento: e-mail/senha e verificação de e-mail. 2FA **obrigatório para staff** (F-09).
- Após o lançamento: login com Google e GitHub (F-08) e 2FA opcional para usuários (F-09).
- Quais ações exigem e-mail verificado: Q12.

## Beta e acesso
- O beta é aberto: qualquer pessoa que cumpra os requisitos pode se cadastrar (D-16).
- A plataforma é gratuita no lançamento (D-15).

## Perfis
- Perfis de desenvolvedores são públicos por padrão, com controles de privacidade (D-06).
- Quais controles existem e a visibilidade de perfis de `client`: Q6.
- **Tags de habilidades** (D-73 a D-75, especificação em `docs/specs/skills-tags.md`, ainda não implementadas): o desenvolvedor escolhe tags entre as habilidades do catálogo da Nova; sem tags livres e sem nível de proficiência; tags são informadas pela pessoa e não verificadas; seguem a privacidade do perfil (D-06). Servem para filtrar desenvolvedores e para a liderança de uma equipe encontrar quem tem determinada tecnologia. Limite por perfil e demais detalhes aguardam aprovação (seção 8 da spec).

## Projetos
- Um projeto aceita contratação **individual** ou **de equipe**, conforme a modalidade publicada (D-04).
- Um projeto individual pode receber várias propostas individuais (D-05).
- **Vagas e propostas recebidas são conceitos separados** (G-02): vagas é quantas contratações o projeto admite; propostas recebidas é quantas candidaturas chegaram (sem limite fixo).
- Projeto individual: **1 vaga por padrão, ajustável de 1 a 10** (D-24). Como projetos de equipe contam vagas: Q3 (parte em aberto).
- Todo projeto é **remunerado** (D-23). Não existe projeto voluntário. A Nova não processa pagamentos (D-08). Como a remuneração é informada: Q22.
- Um projeto só fica público depois de **revisão prévia por moderador** (D-25). Fluxo de rejeição, reenvio e edição após publicar: Q23.

Estados propostos (rascunho 0.1, **não aprovados**; transições e rejeição: Q23):
- `draft`, `published`, `in_review`, `in_progress`, `completed`, `cancelled`.
- Com D-25, `in_review` significa **aguardando revisão prévia por moderador** e vem **antes** de `published`.

Regras herdadas (rascunho 0.1):
- Apenas o proprietário ou administrador autorizado edita um projeto.
- Projeto em rascunho não é público.
- Projeto publicado recebe propostas enquanto estiver aceitando candidaturas.
- Projeto contratado não pode ser alterado de modo a invalidar propostas sem notificar os participantes.
- Transições de estado são validadas no servidor.

## Propostas
- Um desenvolvedor pode propor em nome próprio. Também pode propor **em nome de uma equipe** da qual faça parte, com permissão (D-03). Quais integrantes podem propor em nome da equipe: Q7.
- A modalidade da proposta (individual ou equipe) deve corresponder à modalidade do projeto (D-04).
- Uma proposta pertence a um projeto e a um proponente (desenvolvedor ou equipe).
- A proposta é **somente uma mensagem**, **sem edição** depois de enviada, e pode ser **retirada** pelo proponente (D-26). Sem prazo, valor, contraproposta ou validade nesta fase.
- Só o autor e o `client` dono do projeto veem a proposta.
- Reenvio após retirar e quantas propostas ativas por projeto: Q24.

Estados propostos (rascunho 0.1, Q19): `pending`, `shortlisted`, `accepted`, `rejected`, `withdrawn`.

Regras herdadas (rascunho 0.1):
- O proponente pode retirar sua proposta enquanto não aceita.
- Apenas o `client` proprietário do projeto aceita ou rejeita propostas.
- Aceitar proposta é transacional e **impede contratar além do número de vagas** do projeto.

## Equipes
- Desenvolvedores criam equipes, convidam integrantes e enviam propostas em nome delas (D-03).
- Uma equipe possui líder/proprietário e membros.
- Convites têm estados e expiração.
- Um membro não acessa projeto privado sem associação autorizada.
- Tamanho máximo, papéis, permissões do líder, participação em várias equipes: Q7.

## Contratação
- Aceitar proposta cria um registro de contratação.
- Conteúdo das condições e como mudam: Q4. Evidência de conclusão: Q5.
- Os participantes da contratação (desenvolvedor, ou equipe e seus integrantes) devem constar do registro.

## Mensagens e comentários
- **Chat privado 1:1** e **comentários em projetos** no beta (F-01, F-02), com segurança, denúncia e controle de acesso.
- **Chat em grupo** após o lançamento (F-03).
- Quem pode iniciar conversa, visibilidade dos comentários, acesso de moderadores a conteúdo privado, retenção e anexos: Q8.

## Avaliações
- Avaliações são **bilaterais** e vinculadas a **contratações concluídas**, incluindo avaliações de equipes e de integrantes (D-09). Fase: pós-lançamento imediato (F-06).
- Não é permitida autoavaliação.
- Só depois da conclusão: o contratante avalia cada desenvolvedor contratado e estes avaliam o contratante; integrantes de equipe não se avaliam entre si (D-57).
- Nota de 1 a 5 e comentário opcional (até 1000 caracteres), sem edição (D-58).
- Janela de 14 dias; a avaliação só aparece para a outra parte quando ela também avaliar ou a janela terminar; sem resposta pública (D-59).
- Média e avaliações publicadas aparecem no perfil público do desenvolvedor; a pessoa avaliada pode denunciar e a moderação pode ocultar (D-60).

## Gamificação
- Inclui XP, níveis, medalhas, conquistas, desafios e missões (D-10), em fase própria (F-07).
- Regras de pontuação, antiabuso e visibilidade: Q9.

## Denúncias e moderação
- Existem desde o lançamento (D-11, F-04).
- Admin e moderador têm permissões distintas (D-14, Q13).
- Alvos de denúncia candidatos: perfis, projetos, propostas, comentários e mensagens. A lista final depende de Q8 e Q13.

## Notificações
- Pós-lançamento imediato (F-06). Canais (em aplicação e/ou e-mail): Q21.

## Tarefas e progresso
- Tarefas: implementadas (D-106, issue #12). Pertencem a um contrato já ativo, sem candidatura própria; quem gerencia o contrato cria e atribui a um participante já contratado.
- Entregas e arquivos do workspace (issue #21): requisitos em rascunho, nada decidido ainda — ver `docs/specs/workspace-entregas-arquivos.md` e Q33 a Q40.

## Pagamentos
- Fora do lançamento (D-08). Nenhum dado de cartão é armazenado.
- Não prometer custódia, escrow ou liberação automática antes de contratar provedor e validar obrigações legais.
- Quando houver acordo financeiro entre as partes, ele ocorre fora da plataforma. Como isso aparece nos termos: Q2.

---

## Apêndice — Questões em aberto

Nada abaixo está decidido. As recomendações **não são decisões**. Estas questões migram para o §10 do PRD quando o PRD v1.0 for salvo no repositório.

| ID | Questão | Recomendação (não aprovada) | Bloqueia |
|---|---|---|---|
| Q0 | Texto integral do PRD v1.0 para salvar no repositório | Fornecer o texto; não será inventado nem completado | PRD |
| Q1 | **Resolvida (D-27)** | Uma pessoa pode ter duas contas (uma de cada papel)? Pode trocar de papel? | Uma conta por pessoa no lançamento, sem troca | Identidade |
| Q2 | ~~Projetos voluntários, remunerados ou ambos~~ **Resolvida (D-23):** todo projeto é remunerado | n/a | n/a |
| Q3 | **Resolvida (D-46 e D-47)** — Vagas de projetos de **equipe** (**individual resolvido, D-24**) | Definir junto com a Fase 4 | Equipes |
| Q4 | **Resolvida (D-36)** — Conteúdo das condições de contratação e como mudam | Registro imutável do que foi aceito; alteração por nova versão aceita pelas partes | Contratos |
| Q5 | **Resolvida (D-37)** — Evidência para marcar projeto como concluído | Confirmação das partes; divergência vai para denúncia e moderação | Contratos, avaliações |
| Q6 | **Resolvida (D-28)** | Controles de privacidade do perfil e visibilidade de perfis `client` | Lista mínima de campos sempre públicos; demais opcionais | Perfis |
| Q7 | **Resolvida (D-44, D-45 e D-48)** — Equipes: tamanho, papéis, quem propõe, expiração de convite, várias equipes, quem avalia quem | Definir na especificação do módulo | Equipes |
| Q8 | **Resolvida (D-50, D-52 e D-53)** — Chat/comentários: quem inicia conversa, visibilidade, acesso de moderadores, retenção, anexos | Chat só com vínculo (proposta ou contratação); moderador acessa só via denúncia, com auditoria | Mensagens |
| Q9 | **Resolvida (D-65 a D-70)** — Gamificação: regras de XP, níveis, medalhas, desafios, antiabuso, visibilidade; ranking público por XP | XP por fatos verificados, níveis privados, sem ranking público | Gamificação |
| Q10 | **Resolvida (D-57 a D-60)** — Avaliações: escala, janela, publicação, resposta pública | Publicação simultânea ao fim da janela, para evitar retaliação | Avaliações |
| Q11 | **Abordagem aprovada (D-29); a pendência jurídica da idade autodeclarada permanece** | Como tratar a idade autodeclarada (limitação e pendência jurídica) | Declaração registrada no cadastro, termos e parecer jurídico | Cadastro |
| Q12 | **Resolvida (D-27)** | Telefone obrigatório? Provedor de SMS e custo? Ações que exigem e-mail verificado | Manter opcional até decisão; SMS é custo recorrente | Identidade |
| Q13 | **Resolvida (D-49 e D-51)** — Matriz de permissões de administrador e moderador; criação do primeiro admin | Definir na especificação do admin | Admin |
| Q14 | Tarefas e progresso: escopo detalhado | Especificar quando a fase chegar | Tarefas |
| Q15 | Processo de disputas | Fora do lançamento; apenas denúncia | Moderação |
| Q16 | ~~Onde criar a aplicação~~ **Resolvida (D-22):** na própria pasta do projeto | n/a | n/a |
| Q17 | ~~Variantes acessíveis dos tokens~~ **Resolvida (D-21)** | n/a | n/a |
| Q18 | Retenção, exclusão de conta e direitos do titular (LGPD) | Pendência jurídica, especificada antes do lançamento | Privacidade |
| Q19 | ~~Significado de `in_review`~~ **Resolvida (D-25):** revisão prévia por moderador. Transições e rejeição seguem na Q23 | n/a | n/a |
| Q20 | ~~Edição, validade, contraproposta e limite de propostas~~ **Resolvida em parte (D-26):** só mensagem, sem edição, retirável. Duplicidade e reenvio seguem na Q24 | n/a | n/a |
| Q21 | Canais de notificação | Em aplicação primeiro; e-mail depende do provedor | Notificações |
| Q22 | **Resolvida (D-30)** | Como a remuneração é informada (valor fixo, faixa em R$ ou texto), se é obrigatória e se visitantes a veem | Faixa em R$ (mínimo e máximo) obrigatória e visível; texto livre opcional para forma de pagamento | Projetos |
| Q23 | **Resolvida (D-31)** | Fluxo de revisão: motivo da rejeição, se o projeto volta a rascunho e pode ser reenviado, se editar um projeto publicado exige nova revisão, e estados `closed`/`cancelled` | Rejeição com motivo obrigatório, volta editável e reenviável; editar título, descrição ou remuneração de projeto publicado exige nova revisão | Projetos, moderação |
| Q24 | **Resolvida (D-32)** | Proposta retirada pode ser reenviada? Quantas propostas ativas por desenvolvedor e projeto? | Uma proposta ativa por projeto; depois de retirar, pode enviar uma nova | Propostas |
| Q25 | **Resolvida (D-33)** | Staff mínimo: como criar o primeiro administrador e os moderadores; método de 2FA e recuperação | Primeiro administrador criado por SQL pelo responsável técnico; moderadores concedidos por administrador; 2FA por aplicativo autenticador (TOTP) | Moderação |
| Q26 | **Resolvida (D-34)** | Habilidades exigidas no projeto: o catálogo de habilidades ainda não existe | Adiar `project_skills`; usar só a descrição nesta fase e criar o catálogo depois | Projetos |
| Q27 | **Resolvida (D-35)** | Listagem pública de projetos: filtros, ordenação, busca textual e se o nome do contratante é visível | Filtro por faixa de remuneração, ordem por mais recentes, busca em português; nome do contratante só para usuários logados | Busca |
| Q28 | **Resolvida (D-36)** — Alterar condições de uma contratação já aceita | Adiar; cancelar e recontratar | Contratos (Fase 3) |
| Q29 | **Resolvida (D-38)** — `shortlisted` entra na Fase 3? Rejeição exige motivo? | `shortlisted` opcional; rejeição sem motivo | Contratos (Fase 3) |
| Q30 | **Resolvida (D-39)** — Destino das propostas pendentes quando as vagas esgotam | Passam a `rejected` automaticamente | Contratos (Fase 3) |
| Q31 | **Resolvida (D-40)** — Quem cancela contratação ativa e com qual consequência | Qualquer parte, com motivo obrigatório, auditado | Contratos (Fase 3) |
| Q32 | **Resolvida (D-41)** — Vaga liberada por cancelamento reabre o projeto? | Não nesta fase | Contratos (Fase 3) |
| Q33 | Entrega (issue #21) é sempre ligada a uma tarefa, ou pode existir solta no contrato? | Ligada a uma tarefa; contrato sem tarefas não tem entrega | Workspace — entregas |
| Q34 | Quais tipos de arquivo o workspace aceita (entrega e arquivo avulso) | PDF, imagens (regras do ADR 0009) e `.zip`; nunca executável nem SVG | Workspace — arquivos |
| Q35 | Tamanho máximo por arquivo no workspace | 10 MB | Workspace — arquivos |
| Q36 | Reenvio de entrega após "ajuste solicitado": substitui o arquivo ou mantém histórico de versões? | Mantém histórico | Workspace — entregas |
| Q37 | Participante que não gerencia o contrato pode enviar arquivo avulso ao workspace? | Sim | Workspace — arquivos |
| Q38 | Arquivo impróprio do workspace entra no fluxo de denúncia (ADR 0005)? Quem modera? | Sim, mesmo fluxo já existente | Workspace — arquivos |
| Q39 | Quem exclui um arquivo do workspace: só quem gerencia o contrato, ou também quem enviou? | Quem enviou exclui o próprio arquivo avulso; gestor exclui qualquer um | Workspace — arquivos |
| Q40 | Cota de arquivos por contrato no workspace | A definir junto da ADR de Storage | Workspace — arquivos |

Q4, Q5 e Q28 a Q32 foram aprovadas em 2026-12-01 (D-36 a D-41); ver `docs/specs/contracting.md`.
Q33 a Q40 (issue #21) estão em `docs/specs/workspace-entregas-arquivos.md`, sem decisão ainda.

Pendências técnicas (não de produto), em `docs/architecture/ARCHITECTURE.md`: e-mail transacional, SMS, hospedagem, observabilidade, armazenamento de rate limit e cache.
