# Especificação: gamificação (fase própria, F-07)

**Status:** **aprovada em 2026-12-07 (D-65 a D-70, seção 12) e em implementação.** Resolve a Q9. Já decidido na conversa de 2026-12-07: desafios com prazo entram no primeiro lançamento; valores, níveis e medalhas devem ser revistos pela seção 12.
Referências: `docs/product/DECISIONS.md` (D-10, F-07), `docs/requirements/BUSINESS-RULES.md` (Gamificação, Q9), `docs/product/PRD.md` (fora do escopo: ranking público baseado apenas em XP), `docs/quality/SECURITY.md` (abuso de XP), `docs/design/DESIGN-SYSTEM.md` (componentes de gamificação).

Os valores abaixo são **sugestões** para decisão, não regras aprovadas.

## 1. Objetivo
Dar a quem está começando um caminho visível de progresso (primeiros passos, evidências, entregas) sem estimular abuso nem substituir a reputação baseada em avaliações e entregas. Gamificação **complementa** a reputação; não a substitui.

## 2. Princípios
1. **XP só por fatos verificáveis** pela plataforma (contratação concluída, avaliação publicada, perfil completo), nunca por volume de cliques, mensagens ou propostas.
2. **Sem ranking público por XP** (PRD). O progresso é pessoal; a visibilidade pública é limitada a medalhas escolhidas pela pessoa.
3. **Sem benefício material** nem acesso privilegiado por nível (nada de prioridade em propostas).
4. Só `developer` acumula XP e medalhas no começo; para `client` ver a seção 8.
5. Tudo auditável e reversível pela staff.

## 3. XP e níveis (sugestão)
| Evento | XP | Limite |
|---|---|---|
| Perfil completo (bio, habilidades) | 50 | uma vez |
| Primeira proposta enviada | 20 | uma vez |
| Proposta aceita (contratação criada) | 40 | por contratação |
| Contratação concluída | 100 | por contratação |
| Avaliação publicada com nota 4 ou 5 | 30 | por avaliação, uma por contratação |
| Entrar em uma equipe | 10 | uma vez por equipe, no máximo 3 |

- **Níveis:** limiares crescentes (por exemplo 0, 100, 250, 500, 1000, 2000), com nome e cor. O nível é calculado do XP total.
- XP **nunca diminui** automaticamente; a staff pode estornar por abuso (seção 6).

## 4. Medalhas e conquistas
- **Medalha:** reconhecimento permanente por marco, concedido por regra automática (ex.: "Primeira proposta", "Primeira entrega", "Perfil completo", "Cinco entregas", "Avaliação 5 estrelas").
- **Conquista:** conjunto de condições que agrupa medalhas ou metas maiores.
- Cada medalha tem: código, nome, descrição, critério em português claro e ícone. O catálogo é de dados (migration), alterado só por staff admin.

## 5. Desafios e missões
- **Missão:** meta curta e guiada, ligada a ações reais e verificáveis (ex.: "complete seu perfil", "envie sua primeira proposta"). Sem prazo.
- **Desafio:** meta com prazo (ex.: "conclua uma contratação este mês"), criada pela staff admin, com início e fim.
- Progresso calculado no servidor a partir de eventos da plataforma, nunca informado pelo cliente.
- Recompensa: XP e/ou medalha, dentro dos limites da seção 3.

## 6. Antiabuso
- Eventos de XP gerados **por gatilhos no banco** a partir de fatos (contratação, avaliação), nunca por chamada direta do navegador. Nenhum papel de API escreve em tabelas de XP.
- Cada evento tem chave única (`user_id` + tipo + referência), então não se pontua duas vezes pelo mesmo fato.
- XP de contratação e avaliação só vale se a contratação foi **concluída** e a avaliação **publicada e não oculta**. Avaliação ocultada pela moderação ou contratação sob denúncia procedente estorna o XP relacionado.
- Contas com denúncia procedente de fraude podem ter o XP congelado pela staff, com registro de auditoria.
- Limites por período para eventos repetíveis.

## 7. Dados (candidatos, `DATABASE.md`)
`xp_events` (fato, pontos, referência, estorno), `levels` (catálogo), `badges` e `user_badges`, `achievements` e `user_achievements`, `missions` e `challenges` com `user_mission_progress`. RLS: a pessoa lê o próprio progresso; medalhas marcadas como públicas são legíveis no perfil público; staff admin gerencia catálogos; nada é escrito pela API.

## 8. Telas (candidatas)
- **Meu progresso** (`/progresso`, logado): nível, barra de XP até o próximo, medalhas conquistadas e bloqueadas (com o critério), missões e desafios ativos. Componentes já previstos no design system: medalha, nível/XP, barra de progresso, cartão de conquista, desafio e missão.
- **Perfil público:** medalhas que a pessoa escolher exibir. Sem XP numérico nem nível, para não virar ranking.
- **Admin:** catálogo de medalhas, desafios e estorno de XP (auditado).
- Acessibilidade: progresso comunicado por texto, não só por cor ou barra; `prefers-reduced-motion` respeitado nas animações.

## 9. Perguntas para decidir (Q9)
1. Os valores de XP e os limiares de nível da seção 3 servem, ou quer outros?
2. `client` também terá gamificação (ex.: "primeiro projeto concluído") ou só `developer`?
3. A pessoa pode escolher quais medalhas mostrar no perfil público? (sugestão: sim)
4. Desafios com prazo entram no primeiro lançamento da fase ou só missões?
5. O XP total e o nível ficam privados (sugestão) ou públicos?
6. Posso usar o conjunto inicial de medalhas da seção 4 ou quer lista própria?

## 10. Fora do escopo desta fase
Ranking público por XP, recompensas financeiras ou de visibilidade, conquistas em equipe, loja de itens, compartilhamento em redes sociais.

## 11. Critérios de aceite (se aprovada)
- XP só nasce de fatos verificados, nunca por chamada da interface; testes de banco cobrem duplicidade, estorno e RLS.
- Ninguém lê o progresso de outra pessoa; o perfil público só mostra medalhas escolhidas.
- Telas com estados de carregando, vazio, erro e sucesso, teclado e axe sem violações.

## 12. Proposta revisada (2026-12-07)

Substitui as sugestões das seções 3 a 5 onde divergirem. Respostas da Q9 nesta revisão: (1) valores revistos abaixo; (2) só `developer` por enquanto; (3) a pessoa escolhe as medalhas públicas; (4) **desafios com prazo entram** junto com as missões; (5) XP e nível privados; (6) catálogo de medalhas abaixo.

### 12.1 XP (todos por fatos verificados no banco)
| Evento | XP | Limite |
|---|---|---|
| Perfil completo (bio com 20 ou mais caracteres e perfil público; D-70) | 50 | uma vez |
| Primeira proposta enviada | 20 | uma vez |
| Proposta aceita (contratação criada) | 40 | por contratação |
| Contratação concluída | 100 | por contratação |
| Avaliação publicada com nota 4 ou 5, **recebida** | 30 | por contratação |
| Entrar em uma equipe | 10 | até 3 equipes |

Mudança em relação à seção 3: a avaliação que pontua é a **recebida** (reflete a entrega), não a que a pessoa escreve, para evitar troca de notas combinadas.

### 12.2 Níveis (calculados do XP total, privados)
| Nível | Nome | XP mínimo |
|---|---|---|
| 1 | Iniciante | 0 |
| 2 | Explorador | 100 |
| 3 | Construtor | 250 |
| 4 | Colaborador | 500 |
| 5 | Especialista | 1000 |
| 6 | Referência | 2000 |

### 12.3 Medalhas iniciais (10)
| Código | Nome | Critério |
|---|---|---|
| `profile_complete` | Perfil completo | Bio com 20 ou mais caracteres e perfil público (D-70) |
| `first_proposal` | Primeira proposta | Enviar a primeira proposta |
| `first_hire` | Primeira contratação | Ter uma proposta aceita |
| `first_delivery` | Primeira entrega | Concluir uma contratação |
| `three_deliveries` | Três entregas | Concluir 3 contratações |
| `five_deliveries` | Cinco entregas | Concluir 5 contratações |
| `first_five_star` | Cinco estrelas | Receber uma avaliação publicada com nota 5 |
| `three_five_star` | Reconhecido | Receber 3 avaliações publicadas com nota 5 |
| `team_member` | Em equipe | Entrar em uma equipe |
| `team_delivery` | Entrega em equipe | Concluir uma contratação de equipe |

Nenhuma medalha depende de volume de mensagens, cliques ou propostas (princípio 1).

### 12.4 Missões (sem prazo)
Guiam os primeiros passos e concedem só a medalha correspondente (sem XP extra, para não duplicar a tabela 12.1): completar o perfil; enviar a primeira proposta; ser contratado; concluir a primeira entrega; receber a primeira avaliação.

### 12.5 Desafios com prazo (novos no primeiro lançamento)
- Criados e encerrados só pela **staff admin**, com título, descrição em português, início e fim, **tipo de condição fixo** (contar fatos verificados dentro do período: contratações concluídas, avaliações 4 ou 5 recebidas, propostas aceitas) e a meta numérica.
- Recompensa: XP bônus de **no máximo 100** e/ou uma medalha, **uma vez por pessoa por desafio**.
- Progresso calculado no banco a partir dos mesmos fatos que geram XP; só conta o que ocorre entre início e fim; estorno de um fato reduz o progresso e, se necessário, estorna a recompensa.
- Não há desafio sem fim, nem condição livre digitada pela staff (evita regra ambígua ou abusável).

### 12.6 Implementação (2026-12-07)
Aprovada e implementada: D-65 a D-70, ADR 0007. Adaptações feitas na implementação, todas dentro do que a seção 12 permite:
- **Perfil completo** = bio com 20 ou mais caracteres e perfil público (D-70), pois o perfil não tem habilidades por pessoa.
- **Missão "primeira avaliação"** concede a medalha `first_five_star` e foi escrita como "primeira avaliação 5 estrelas".
- **Desafios** pagam só XP (1 a 100) nesta versão; recompensa em medalha, conquistas e administração do catálogo de medalhas ficam para depois.
- **Contrato cancelado** não conta como contratação (estorna o XP de proposta aceita).
