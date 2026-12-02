# Especificação: gamificação (fase própria, F-07)

**Status:** **PROPOSTA, aguardando aprovação.** Nenhum código nem migration deve ser criado antes disso. Resolve a Q9 se aprovada.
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
