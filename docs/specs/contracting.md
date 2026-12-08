# Especificação: contratação individual (Fase 3)

**Status:** **aprovada em 2026-12-01 (D-36 a D-43) e implementada**, com migrations **aplicadas** (2026-12-07) ao projeto remoto. Ver `docs/adr/0004-contracting.md`.
Referências: `docs/product/DECISIONS.md` (D-02, D-04, D-05, D-08, D-23 a D-26, G-02), `docs/requirements/BUSINESS-RULES.md` (Propostas, Contratação), `docs/architecture/AUTHORIZATION.md`, `docs/specs/projects-proposals.md`, `docs/adr/0003-staff-projects-proposals.md`.

## 1. Escopo
**Inclui:** o contratante dono analisar propostas (pré-selecionar, rejeitar e aceitar), aceitar proposta de forma transacional respeitando as vagas, o registro de contratação com seu participante, o acompanhamento do estado pelas duas partes e a conclusão da contratação.
**Não inclui (continuam aprovados, em fase posterior):** equipes e propostas de equipe (Fase 4), denúncias (Fase 5), chat e comentários (Fase 6), avaliações e notificações (pós-lançamento), tarefas e progresso (F-05), pagamentos (D-08), disputas (Q15).

## 2. Pré-requisito técnico
As migrations das Fases 2A e 2B **ainda não foram aplicadas ao projeto remoto**. A Fase 3 estende `projects` e `proposals`, então a aplicação e a verificação delas (testes remotos e E2E do fluxo) vêm antes de qualquer migration nova.

## 3. Regras (decisões aprovadas e propostas)

**Aprovadas (já valem):**
- Só o `client` dono do projeto aceita ou rejeita propostas.
- Aceitar proposta é **transacional** e **não contrata além das vagas** (G-02: vagas e propostas são conceitos separados).
- Vagas de 1 a 10 (D-24). Projeto individual aceita várias propostas e várias contratações até o limite de vagas (D-05).
- A Nova não processa pagamentos nem custodia valores (D-08). O acordo financeiro ocorre fora da plataforma.
- Proposta é só mensagem e não é editável (D-26). Não há valor nem prazo na proposta.

**Propostas para aprovação (Q4 e Q5 e novas):**
- **Q4 (condições):** como a proposta não tem valor nem prazo, a contratação registra um **instantâneo imutável** do que o contratante viu ao aceitar: título, descrição, faixa de remuneração e forma de pagamento do projeto **e** a mensagem da proposta, com a data. Esse registro nunca é alterado. Mudar as condições exige nova versão aceita pelas partes, que **fica fora desta fase** (Q28).
- **Q5 (conclusão):** o projeto/contratação é concluído por **confirmação de ambas as partes**. Se só uma confirmar, a contratação continua `active`. Divergência não tem fluxo próprio nesta fase: usa a denúncia quando a Fase 5 existir (sem disputas, Q15).

### Estados de proposta (estende `pending` e `withdrawn`)
```
pending ──pré-selecionar──> shortlisted ──aceitar──> accepted
   │                              │
   ├──rejeitar──> rejected <──────┤ (rejeitar)
   └──aceitar──> accepted
pending | shortlisted ──retirar (autor)──> withdrawn
```
- `shortlisted` é opcional (Q29). `accepted`, `rejected` e `withdrawn` são finais.
- Propostas `pending` ou `shortlisted` de um projeto **fechado ou cancelado** passam a `withdrawn` (comportamento já existente no cancelamento) ou a `rejected` quando as vagas se esgotam (Q30).

### Estados de contratação
```
active ──ambas as partes confirmam──> completed
active ──cancelar (qualquer parte, com motivo)──> cancelled   (Q31)
```
- Uma contratação nasce `active` na aceitação.

### Vagas e estado do projeto
- Ao aceitar, `vagas ocupadas = contratações não canceladas do projeto`. Se for igual a `slots`, o projeto passa de `published` para `in_progress` e **deixa de receber propostas** (Q30 trata o destino das demais pendentes).
- Se uma contratação for cancelada e houver vaga livre, o projeto **não reabre sozinho** nesta proposta (Q32).
- Quando todas as contratações do projeto estão `completed`, o projeto vai para `completed`.
- Um projeto com contratação `active` **não pode ser editado nem cancelado** (D-42); precisa cancelar a contratação antes. Fechar para novas propostas continua permitido.
- Editar projeto com contratação ativa fica bloqueado (as condições aceitas são o instantâneo, mas a regra "não invalidar propostas sem notificar", `BUSINESS-RULES`, ainda vale e não há notificações).

## 4. Critérios de aceite (Given/When/Then)

**Análise**
- Dado o `client` dono e uma proposta `pending`, quando pré-seleciona, então ela fica `shortlisted` e o autor vê o novo estado.
- Dado um `client` que não é dono, quando tenta aceitar, rejeitar ou pré-selecionar, então o banco nega.
- Dado um `developer`, quando tenta aceitar a própria proposta, então é negado.
- Dado uma proposta `withdrawn`, `rejected` ou `accepted`, quando o dono tenta mudar o estado, então é rejeitado.
- Dado o dono ao rejeitar, então o autor vê `rejected` (sem motivo obrigatório, Q29).

**Aceitação**
- Dado um projeto `published` com vagas livres e proposta `pending` ou `shortlisted`, quando o dono aceita, então, na mesma transação, a proposta vira `accepted`, nasce uma contratação `active` com o instantâneo das condições e o autor da proposta como participante.
- Dado que duas aceitações chegam ao mesmo tempo para a última vaga, então só uma conclui e a outra falha com mensagem clara (bloqueio de linha do projeto).
- Dado um projeto com `slots = 3`, então o dono consegue aceitar 3 propostas e a 4ª é negada.
- Dado um projeto que não está `published` (rascunho, em revisão, fechado, cancelado, lotado), então aceitar é negado.
- Dado que aceitei, então o instantâneo não muda se o projeto for editado depois (a edição fica bloqueada de qualquer forma).
- Dado a vaga final ocupada, então o projeto vira `in_progress` e some da listagem pública (Q30 define as demais propostas).

**Contratação**
- Dado uma contratação `active`, quando o contratante confirma a conclusão, então fica registrada a confirmação dele e a contratação continua `active` até o desenvolvedor confirmar.
- Dado que as duas partes confirmaram, então a contratação vira `completed` e, se for a última do projeto, o projeto vira `completed`.
- Dado a mesma parte confirmando duas vezes, então a segunda chamada não muda nada (idempotente).
- Dado um terceiro (outro `client`, outro `developer` ou visitante), quando lê a contratação, então o banco retorna vazio.
- Dado um moderador, então **não** lê contratações (acesso só via denúncia, Fase 5, com auditoria).

**Interface**
- Telas com carregamento, vazio, erro e sucesso; ações destrutivas (rejeitar, cancelar contratação) pedem confirmação; acessíveis por teclado e com axe sem violações.

## 5. Modelo de dados proposto (conceitual, sem migration ainda)
| Tabela / mudança | Colunas essenciais | Notas |
|---|---|---|
| `proposal_status` | adicionar `shortlisted`, `accepted`, `rejected` | Valores de enum só se adicionam; nova migration (as aplicadas não mudam) |
| `project_status` | adicionar `in_progress`, `completed` | Já previstos na especificação 2A/2B para esta fase |
| `contracts` | `id`, `project_id`, `proposal_id` (único), `client_id`, `status`, `terms_snapshot` (jsonb imutável), `client_confirmed_at`, `developer_confirmed_at`, `completed_at`, `cancelled_at`, `cancel_reason`, `created_at` | `proposal_id` único garante 1 contratação por proposta |
| `contract_participants` | `contract_id`, `developer_id`, `kind` (`individual`) | Existe desde já para a Fase 4 (equipe e integrantes) sem mudar o modelo (D-04) |

Restrições no banco: um gatilho ou a própria função impede imutabilidade de `terms_snapshot`; contagem de vagas dentro da função com `SELECT ... FOR UPDATE` no projeto.

## 6. RLS e funções propostas
Mesmo padrão das Fases 2A e 2B: **nenhuma escrita direta**; todas por função `SECURITY DEFINER` com `search_path` fixo, que revalida quem chama e o estado atual. `service_role` recebe privilégios explícitos nas tabelas novas (lição do ADR 0003).

| Função | Quem | Faz |
|---|---|---|
| `shortlist_proposal(p_id)` | `client` dono | `pending` para `shortlisted` |
| `reject_proposal(p_id)` | `client` dono | `pending`/`shortlisted` para `rejected` |
| `accept_proposal(p_id)` | `client` dono | Trava o projeto, confere vagas, cria contratação e participante, atualiza estados |
| `confirm_completion(p_contract_id)` | contratante ou desenvolvedor da contratação | Registra a confirmação da parte; conclui quando ambas |
| `cancel_contract(p_contract_id, p_reason)` | uma das partes | `active` para `cancelled`, com motivo |

| Tabela | SELECT | INSERT/UPDATE/DELETE |
|---|---|---|
| `contracts` | contratante da contratação; desenvolvedor participante | nenhuma (só funções) |
| `contract_participants` | os mesmos | nenhuma |
| `proposals` (ajuste) | autor e dono continuam como hoje; novos estados seguem a mesma regra | nenhuma (só funções) |

## 7. Segurança e riscos
- **Corrida nas vagas:** resolvida com bloqueio de linha do projeto dentro de `accept_proposal`. Teste de concorrência obrigatório.
- **Elevação de privilégio:** `client_id` e `developer_id` vêm da proposta e do projeto no banco, nunca do cliente HTTP.
- **Adulteração das condições:** `terms_snapshot` é gravado uma vez e protegido contra atualização.
- **Falta de notificações:** o desenvolvedor só descobre a decisão ao voltar à página (já registrado no ADR 0003). Risco de UX aceito até a fase de notificações.
- **Conclusão sem prova (Q5):** confirmação mútua não impede conluio nem fraude de avaliações futuras (SECURITY, D-09). Anotar para a Fase 5 e para as avaliações.
- **Privacidade (LGPD):** a contratação liga duas pessoas. Exibir só o necessário (nome público e papel), nunca e-mail ou dados de `profile_private`. Retenção segue em aberto (Q18).
- **Spam:** continua sem rate limit próprio; aceitar/rejeitar em massa pelo dono é de baixo risco, mas registrar.
- **Linguagem:** a interface **não** promete pagamento, garantia nem proteção; deixa claro que o acordo financeiro é fora da Nova (D-08).

## 8. Testes
- **Unitários:** schemas Zod das ações, máquina de estados de proposta, contratação e projeto.
- **Banco (PGlite, `tests/db`):** cada função com casos permitidos e negados por papel; vagas (1 a 10); concorrência da última vaga; imutabilidade do instantâneo; projeto não cancelável com contratação ativa; confirmação mútua e idempotência; RLS de leitura (dono, participante, terceiro, moderador, visitante).
- **Mutação:** remover o bloqueio de linha, a checagem de vagas e a checagem de dono, e confirmar que testes quebram (como no ADR 0003).
- **RLS remoto (`npm run test:rls`):** após aplicar as migrations.
- **E2E:** propor, pré-selecionar, aceitar, ver a contratação nas duas contas, confirmar conclusão; acessibilidade (axe) nas telas novas.

## 9. Telas previstas (nomes em português, código em inglês)
- `/meus-projetos/[id]` (existente): lista de propostas com ações pré-selecionar, rejeitar e aceitar.
- `/minhas-propostas` (existente): mostra os novos estados.
- `/contratacoes` e `/contratacoes/[id]` (novas): lista e detalhe para as duas partes, com confirmação de conclusão e cancelamento.

## 10. Plano de implementação sugerido (após aprovação)
1. Aplicar e verificar as migrations 2A e 2B no remoto.
2. Migration: enums novos, `contracts`, `contract_participants`, funções e RLS, com testes de banco.
3. Ações do servidor e schemas Zod.
4. Telas do contratante (analisar e aceitar) e do desenvolvedor (estados).
5. Telas de contratação e conclusão.
6. E2E, axe, `npm run check`, ADR 0004 e `CHANGELOG`.

## 11. Perguntas em aberto que bloqueiam o código
| ID | Questão | Recomendação (não aprovada) |
|---|---|---|
| **Q4** | Conteúdo das condições e como mudam | Instantâneo imutável (projeto e mensagem) ao aceitar; versões novas ficam fora da Fase 3 |
| **Q5** | Evidência de conclusão | Confirmação de ambas as partes; sem disputas (Q15) |
| **Q28** | Alterar condições depois de aceitas | Adiar: cancelar e recontratar, se necessário |
| **Q29** | `shortlisted` entra agora? Motivo ao rejeitar? | Sim, `shortlisted` opcional; rejeição sem motivo e sem mensagem ao autor |
| **Q30** | Quando as vagas esgotam, o que acontece com as propostas `pending`/`shortlisted` restantes? | Passam a `rejected` automaticamente |
| **Q31** | Quem pode cancelar uma contratação ativa e com qual consequência | Qualquer parte, com motivo obrigatório (10+ caracteres), sem multa; registrado em auditoria |
| **Q32** | Vaga liberada por cancelamento reabre o projeto? | Não nesta fase; contratante publica novo projeto |
