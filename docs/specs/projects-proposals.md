# Especificação: staff mínimo, projetos e propostas individuais (Fases 2A e 2B)

**Status:** **implementada** (código, migrations e 62 testes de banco), com as decisões D-30 a D-35 aprovadas. As migrations ainda **não foram aplicadas** ao projeto remoto. Ver `docs/adr/0003-staff-projects-proposals.md`. Referências: `docs/product/DECISIONS.md` (D-04, D-05, D-08, D-11, D-14, D-23 a D-26, F-04, F-09, G-02), `docs/requirements/BUSINESS-RULES.md`, `docs/architecture/AUTHORIZATION.md`, `docs/specs/identity.md`.

Q22 a Q27 foram aprovadas em 2026-11-27 (D-30 a D-35).

## 1. Escopo
**Inclui:** staff mínimo (moderador e administrador com 2FA), projetos individuais com revisão prévia, listagem e detalhe público, propostas individuais (só mensagem) e a análise delas pelo contratante.
**Não inclui (continuam aprovados, em fase posterior):** projetos e propostas de equipe (Fase 4), aceitar proposta e contratação (Fase 3), denúncias e painel completo (Fase 5), comentários e chat (Fase 6), notificações e avaliações, habilidades exigidas (Q26).

## 2. Dependência que muda a ordem
D-25 (revisão prévia) exige um moderador para o primeiro projeto ficar público. Logo, a **Fase 2A (staff mínimo) vem antes da 2B**. Etapas propostas, em ordem de dependência:

| Etapa | Entrega | Depende de |
|---|---|---|
| 2A.1 | Tabela de staff (moderador, administrador), primeiro administrador (Q25) | — |
| 2A.2 | 2FA por aplicativo autenticador (TOTP) obrigatório para staff, exigindo AAL2 | 2A.1 |
| 2A.3 | `audit_log` (somente inserção) | 2A.1 |
| 2B.1 | `projects`: criar e editar rascunho (contratante) | — |
| 2B.2 | Enviar para revisão (`draft` para `in_review`) | 2B.1 |
| 2B.3 | Fila de revisão: aprovar e rejeitar com motivo | 2A.2, 2A.3, 2B.2 |
| 2B.4 | Listagem e detalhe públicos de projetos aprovados | 2B.3 |
| 2B.5 | `proposals`: enviar e retirar (desenvolvedor) | 2B.4 |
| 2B.6 | Contratante vê as propostas do próprio projeto | 2B.5 |

## 3. Regras (decisões aprovadas e propostas)
- Todo projeto é **remunerado** (D-23). A Nova não processa pagamentos (D-08).
- **Vagas** do projeto individual: padrão 1, de 1 a 10 (D-24). Independente do número de propostas (G-02).
- Só `client` cria projetos. Só `developer` envia propostas. O dono nunca é enviado pelo cliente: vem da sessão.
- Um `client` **não pode** enviar proposta (papel único, D-02), então não há proposta ao próprio projeto.
- Projeto público só após **revisão prévia por moderador** (D-25).
- Proposta: **somente mensagem, sem edição, retirável** (D-26). Só autor e contratante dono a veem.
- Campos do projeto (proposta, depende de Q22 e Q26): título, descrição, remuneração (**Q22**), vagas, estado.

### Estados (proposta, Q23)
```
draft ──enviar──> in_review ──aprovar──> published ──fechar──> closed
  ^                   │
  └──── rejeitar ─────┘ (com motivo; editável e reenviável)
draft | in_review | published ──cancelar──> cancelled
```
- Projeto só recebe propostas em `published`.
- `in_progress` e `completed` ficam para a Fase 3.
- Editar título, descrição ou remuneração de projeto `published` volta para `in_review` (Q23).

### Estados de proposta
`pending` (enviada) e `withdrawn` (retirada) nesta fase. `shortlisted`, `accepted` e `rejected` entram quando o contratante puder agir (Fase 3). Reenvio após retirar e duplicidade: **Q24**.

## 4. Critérios de aceite (Given/When/Then)

**Staff**
- Dado um moderador sem 2FA ativo, quando acessa a fila de revisão, então é levado a configurar o 2FA e não vê nenhum projeto.
- Dado um usuário comum, quando chama a API de revisão, então o banco nega (RLS), mesmo que a interface esconda o botão.
- Dado um moderador, quando aprova ou rejeita, então a ação grava no `audit_log` com autor, alvo e momento.

**Projetos**
- Dado um `client`, quando cria um projeto com título, descrição, remuneração e vagas entre 1 e 10, então ele nasce em `draft`, invisível ao público.
- Dado vagas 0, 11 ou não inteiro, então é rejeitado no servidor e no banco.
- Dado um `developer`, quando tenta criar projeto, então é negado.
- Dado um projeto `in_review`, quando o contratante tenta editá-lo, então é bloqueado até a decisão.
- Dado um projeto rejeitado, então o contratante vê o motivo, edita e reenvia.
- Dado um projeto `published`, então qualquer visitante o vê na listagem e no detalhe; `draft`, `in_review`, `cancelled` e rejeitado não aparecem.

**Propostas**
- Dado um `developer`, quando envia uma mensagem (1 a 2000 caracteres, **Q24** para limites) a um projeto `published`, então a proposta é criada como `pending`.
- Dado um projeto que não é `published`, então a proposta é negada.
- Dado que já tenho proposta ativa neste projeto, quando envio outra, então é bloqueado (Q24).
- Dado outro desenvolvedor, quando tenta ler minha proposta, então o banco retorna vazio.
- Dado o contratante dono, então vê as propostas do próprio projeto e nenhuma de outros.
- Dado que retirei a proposta, então ela aparece como retirada e não pode ser editada.

## 5. Modelo de dados proposto (conceitual, sem migration ainda)
| Tabela | Colunas essenciais | Notas |
|---|---|---|
| `staff_members` | `user_id`, `role` (`moderator`, `administrator`), `granted_by`, `created_at` | Sem escrita pela API; concessão por administrador ou SQL (Q25) |
| `audit_log` | `id`, `actor_id`, `action`, `target_type`, `target_id`, `created_at` | Só inserção, leitura só administrador |
| `projects` | `id`, `owner_id`, `title`, `description`, `remuneration_*` (Q22), `slots` (1 a 10), `status`, `review_note`, `created_at`, `updated_at` | `CHECK` em vagas e em transições; `owner_id` vem de `auth.uid()` |
| `proposals` | `id`, `project_id`, `developer_id`, `message`, `status`, `created_at` | Índice único parcial para uma ativa por projeto (Q24) |

Transições de estado só por **funções no banco** (RPC), não por `UPDATE` livre, para garantir quem pode mudar de qual estado para qual.

## 6. RLS proposta (por operação)
| Tabela | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `projects` | `published` para todos; o dono lê os próprios; moderador lê `in_review` (com AAL2) | só `client`, `owner_id = auth.uid()`, estado `draft` | dono, só em `draft` ou rejeitado; mudança de estado só por RPC | nenhuma |
| `proposals` | autor; dono do projeto | só `developer`, projeto `published`, `developer_id = auth.uid()` | retirar, só pelo autor, por RPC | nenhuma |
| `staff_members` | o próprio; administrador | nenhuma | nenhuma | nenhuma |
| `audit_log` | administrador | só por RPC | nenhuma | nenhuma |

## 7. Segurança e riscos
- **Elevação de privilégio:** nenhuma rota pública cria staff. O primeiro administrador é criado fora da aplicação (Q25).
- **2FA de staff** é verificado no **banco** (AAL2 na política), não só na interface.
- **Corrida na revisão:** dois moderadores decidindo o mesmo projeto. A transição por RPC com bloqueio de linha evita decisão dupla.
- **Troca depois da aprovação** (iscas): editar campos relevantes de projeto publicado exige nova revisão (Q23).
- **Spam de propostas:** sem rate limit próprio (lacuna do módulo de identidade). Registrar como risco.
- **Conteúdo público:** descrição de projeto é texto simples, renderizado sem HTML.
- **Visibilidade do contratante** (Q27): decidir antes da listagem pública.

## 8. Testes
- Unitários: schemas Zod, máquina de estados, regras de vagas.
- RLS (`npm run test:rls`): para cada linha da seção 6, casos permitidos **e negados**, com usuários de papéis diferentes (visitante, contratante dono, outro contratante, desenvolvedor, moderador com e sem AAL2, administrador).
- E2E: criar, enviar para revisão, aprovar, ver na listagem, propor, retirar; acessibilidade (axe) nas páginas novas.

## 9. Perguntas em aberto que bloqueiam o código
**Q22** (como a remuneração é informada), **Q23** (fluxo de rejeição e edição), **Q24** (reenvio e duplicidade de propostas), **Q25** (primeiro administrador e 2FA), **Q27** (filtros e visibilidade do contratante). **Q26** (habilidades) é recomendado adiar.
