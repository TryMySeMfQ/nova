# Especificação: workspace da contratação — entregas e arquivos (issue #21)

**Status:** rascunho de requisitos (product-spec). **Nenhuma decisão nova aprovada ainda; nenhum código ou migration criado para entregas/arquivos.**
Referências: `docs/product/DECISIONS.md` (D-91, D-93, D-96 a D-98, D-106), `docs/specs/novadev-areas.md` (seção 3, itens 9; seção 7, fase 7), `docs/adr/0009-image-storage.md` (padrão de segurança de Storage já aceito), `docs/requirements/BUSINESS-RULES.md` (apêndice de questões em aberto).

## 1. Contexto e escopo

A issue #21 pede o resto do workspace de contratação: **tarefas** (feito, D-106, `/contratacoes/[id]/tarefas`), **entregas** e **arquivos**. A própria issue registra que está bloqueada pelo mesmo motivo que #12 (workspace de equipe): "entregas" só tem decisão de alto nível (D-93) e "arquivos" depende de uma política de Storage que ainda não existe para este caso de uso (`novadev-areas.md`, seção 3, item 9).

Este documento cobre só **entregas** e **arquivos** do workspace de uma contratação já ativa (individual ou de equipe — mesma infraestrutura, reaproveitando o padrão de `is_contract_manager`/`is_contract_developer_side` de D-106). Chat e calendário do workspace continuam fora (placeholders "Em breve" em `ContractWorkspaceNav`).

**Inclui (que está maduro o bastante pra especificar):**
- Registrar uma entrega (arquivo opcional + descrição) ligada a uma tarefa ou ao contrato.
- Fluxo de revisão da entrega: enviada → aprovada ou com pedido de ajuste.
- Upload e listagem de arquivos do workspace, independente de estarem ligados a uma entrega.

**Não inclui nesta fatia:**
- Chat de equipe e anexos de chat (D-91 já aprova anexos via Storage, mas a implementação do chat de equipe é item próprio, fora daqui).
- Calendário do workspace.
- Qualquer coisa que dependa de pagamento ou de marco financeiro (D-95: financeiro não é implementado agora).
- Versionamento completo de arquivo (histórico de substituições) além do necessário para reenvio de entrega rejeitada (ver Q36).

## 2. O que já está decidido (não é esta especificação que decide)

- **D-93:** tarefas pertencem a um contrato já ativo; "entregas e aprovações complementam a confirmação das duas partes" (D-37). Ou seja, entrega é um conceito **a mais**, não substitui a confirmação mútua de conclusão que já existe em `confirm_completion`.
- **D-106:** quem gerencia o contrato (contratante, ou do lado do desenvolvedor o profissional individual ou a liderança da equipe, via `is_contract_developer_side`) tem o papel de "gestor"; o participante atribuído tem papel de "responsável". Mesma distinção deve valer aqui: ver seção 5.
- **ADR 0009 (D-96 a D-98):** padrão de segurança já aceito para Storage no projeto — bucket privado, leitura só por URL assinada gerada no servidor, escrita só do dono via policy no próprio prefixo, limite de tamanho e tipo verificado pelo conteúdo (nunca só pela extensão), nenhum SVG, nunca `service_role` no navegador. **A ADR de arquivos do workspace (seção 6) deve seguir o mesmo padrão de segurança**, mesmo sendo uma decisão técnica própria (dono, prefixo e regra de acesso são diferentes de imagem de perfil).
- **D-91:** chat tem anexos via Storage — mas sem decisão própria de bucket ainda. Se a ADR de arquivos do workspace (seção 6) for aprovada primeiro, ela deve ser desenhada para ser reaproveitável pelo chat depois, sem precisar de uma segunda ADR de Storage.

## 3. Personas e histórias de usuário

**Entregas**

- Como responsável por uma tarefa (participante atribuído), quero marcar uma entrega como enviada, com um arquivo e uma descrição do que foi feito, para que quem gerencia o contrato possa revisar.
- Como quem gerencia o contrato (contratante, ou o desenvolvedor/liderança do outro lado), quero aprovar ou pedir ajuste numa entrega enviada, com um comentário, para que o histórico do contrato registre o que foi aceito.
- Como participante do contrato (qualquer papel), quero ver a lista de entregas e seus estados, para acompanhar o progresso sem depender só do chat.

**Arquivos**

- Como participante do contrato, quero enviar um arquivo ao workspace (sem precisar vincular a uma tarefa ou entrega), para compartilhar material de apoio (ex.: um documento de requisitos).
- Como participante do contrato, quero ver a lista de arquivos enviados, com quem enviou e quando, para encontrar o que preciso sem pedir de novo no chat.
- Como quem gerencia o contrato, quero poder excluir um arquivo enviado por engano ou impróprio, para manter o workspace organizado (ver Q38 sobre denúncia/moderação).

## 4. Critérios de aceite (Given/When/Then)

```
Dado um contrato ativo com uma tarefa atribuída a mim
Quando eu envio uma entrega com arquivo e descrição para essa tarefa
Então a entrega aparece como "enviada" para as duas partes
  E quem gerencia o contrato recebe a entrega para revisar

Dado uma entrega "enviada" num contrato que eu gerencio
Quando eu aprovo a entrega
Então o estado muda para "aprovada"
  E a entrega não pode mais ser editada ou excluída pelo autor

Dado uma entrega "enviada" num contrato que eu gerencio
Quando eu peço ajuste, com um comentário obrigatório
Então o estado muda para "ajuste solicitado"
  E o responsável original pode enviar uma nova versão

Dado um contrato cancelado ou concluído
Quando alguém tenta enviar uma nova entrega ou arquivo
Então a ação é recusada (mesma regra de só leitura que já vale para tarefas, D-106)

Dado um arquivo enviado ao workspace
Quando um participante abre a lista de arquivos
Então só vê arquivos do próprio contrato, nunca de outro contrato ou perfil

Dado um arquivo que não é do tipo ou tamanho permitido
Quando o envio é tentado
Então o servidor recusa antes de gravar, com mensagem clara (mesmo padrão do ADR 0009)
```

## 5. Papéis e permissões (proposta, segue o padrão de D-106)

| Ação | Responsável (participante atribuído) | Gestor do contrato | Outro participante | Visitante/fora do contrato |
|---|---|---|---|---|
| Enviar entrega (de uma tarefa atribuída a si) | Sim | Sim | Não | Não |
| Aprovar / pedir ajuste numa entrega | Não (nem a sua própria) | Sim | Não | Não |
| Reenviar entrega com "ajuste solicitado" | Sim (a sua) | Sim | Não | Não |
| Enviar arquivo avulso ao workspace | Sim | Sim | **Q37** | Não |
| Ver entregas e arquivos | Sim | Sim | Sim | Não |
| Excluir arquivo | Não (o próprio, **Q39**) | Sim | Não | Não |

RLS: leitura só para `client_id` e participantes do contrato (mesmas duas policies de `tasks`, D-106). Escrita só por função `SECURITY DEFINER`, nunca direta — mesmo padrão de toda a Fase 3+.

## 6. Arquivos: o que a ADR de Storage própria precisa decidir

Não é esta especificação que decide a ADR técnica (ela vem depois, como fez o ADR 0009 para imagem). Mas o requisito de produto já aponta o que a ADR precisa cobrir:

- Nome e isolamento do bucket (prefixo por contrato, nunca por usuário global, já que o acesso é por contrato).
- Tipos de arquivo aceitos (ao menos PDF e imagens; **Q34** decide a lista completa — código-fonte em `.zip`? Planilhas?) e tamanho máximo por arquivo (**Q35**).
- Se arquivo malicioso/impróprio entra no fluxo de denúncia existente (ADR 0005), como a imagem de perfil entra hoje (**Q38**).
- Quantos arquivos por contrato (cota, como D-98 limita imagem por finalidade) — **Q40**.
- O que acontece com os arquivos quando o contrato é cancelado, concluído ou (se existir no futuro) quando uma conta é excluída — retenção (**Q18**, ainda em aberto, se aplica aqui também).

## 7. Perguntas em aberto que bloqueiam o código

Nada abaixo está decidido. Recomendações não são decisões.

| ID | Questão | Recomendação (não aprovada) | Bloqueia |
|---|---|---|---|
| Q33 | Entrega é sempre ligada a uma tarefa, ou pode existir solta no contrato (sem tarefa)? | Ligada a uma tarefa; contrato sem tarefas não tem entrega — simplifica o modelo e reaproveita a autorização de D-106 | Modelo de dados de `deliverables` |
| Q34 | Quais tipos de arquivo são aceitos (entrega e arquivo avulso)? | PDF, imagens (mesmas regras do ADR 0009) e `.zip`; nunca executável nem SVG | ADR de Storage do workspace |
| Q35 | Tamanho máximo por arquivo | 10 MB, acima do limite de imagem de perfil (2–4 MB) por ser conteúdo de trabalho | ADR de Storage do workspace |
| Q36 | Reenvio depois de "ajuste solicitado" substitui o arquivo anterior ou mantém histórico de versões? | Mantém histórico (cada envio é uma linha nova), já que é prova de trabalho entre as partes | Modelo de dados de `deliverables` |
| Q37 | Participante que não gerencia o contrato (ex.: integrante de equipe sem ser líder) pode enviar arquivo avulso? | Sim, só leitura/escrita de arquivo avulso é mais permissiva que entrega — mas precisa decisão explícita | Permissões |
| Q38 | Arquivo impróprio ou malicioso entra no fluxo de denúncia (ADR 0005)? Quem modera? | Sim, mesmo fluxo de denúncia de perfil/projeto já existente | ADR de Storage do workspace |
| Q39 | Quem exclui um arquivo: só quem gerencia o contrato, ou também quem enviou? | Quem enviou pode excluir o próprio arquivo avulso (não a entrega aprovada); gestor exclui qualquer um | Permissões |
| Q40 | Cota de arquivos por contrato | A definir junto da ADR de Storage, por custo de armazenamento | ADR de Storage do workspace |

## 8. Fora de escopo nesta especificação

- Analytics/telemetria de uso: o projeto não tem sistema de eventos hoje; não inventado aqui.
- Processamento de arquivo (preview, conversão, antivírus externo): primeira versão só grava e serve por URL assinada, mesmo recorte do ADR 0009.
- Pagamento ou marco financeiro ligado à aprovação de entrega: D-95 mantém financeiro fora do lançamento.

## 9. Próximos passos (depois da aprovação das questões acima)

1. Responder Q33 a Q40 (ou ao menos as que bloqueiam o primeiro recorte).
2. ADR de Storage do workspace (equivalente ao ADR 0009, mas para `deliverables`/arquivos de contrato), com o padrão de segurança da seção 2.
3. Modelo de dados (`deliverables`, bucket e policies), funções `SECURITY DEFINER`, testes de banco (PGlite) e RLS remoto — como D-106 fez para tarefas.
4. Telas: `/contratacoes/[id]/entregas` e `/contratacoes/[id]/arquivos`, mesmo padrão de rota do workspace já criado para tarefas.
