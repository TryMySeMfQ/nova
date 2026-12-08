# ADR 0007: Gamificação derivada de fatos

**Status:** aceito (decisões D-65 a D-70); migration `20261207100000_gamification.sql` **aplicada** (2026-12-07) ao projeto remoto  
**Data:** 2026-12-07  
Referências: `docs/specs/gamification.md` (seção 12), `docs/architecture/DATABASE.md`, `docs/quality/SECURITY.md`.

## Contexto
A gamificação precisa dar progresso visível a quem está começando sem virar ranking nem permitir XP fabricado. Os fatos que pontuam (perfil, propostas, contratações, avaliações, equipes) já existem no banco, e algumas dessas coisas mudam sem uma ação do usuário (janela de 14 dias que publica avaliações, moderação que oculta, contrato cancelado).

## Decisões técnicas
- **XP é derivado de fatos, não registrado por quem pontua.** A função interna `gamification_facts(user)` lista todos os fatos que valem XP agora; `gamification_sync(user)` os grava em `xp_events` com chave única `(user, tipo, referência)`. Assim, um fato conta uma vez por construção, e uma duplicata é impossível mesmo com chamadas concorrentes (`on conflict do nothing`).
- **Estorno automático e reversível.** Se o fato deixa de valer (avaliação oculta, contrato cancelado), o evento é marcado como estornado; se voltar a valer, é restaurado. Estorno **manual** do administrador nunca é desfeito pelo sistema (`reversed_by`).
- **Gatilhos mais recálculo na leitura.** Gatilhos em `proposals`, `contract_participants`, `contracts`, `reviews`, `team_members` e `profiles` chamam o sync no momento do fato. Como a publicação de avaliações por tempo não tem evento, `my_progress()` recalcula ao abrir `/progresso`. Alternativa descartada: dar XP dentro das funções existentes (`accept_proposal` etc.), que espalharia regra de pontuação por várias funções já testadas.
- **Medalhas derivadas dos eventos ativos.** A pessoa mantém a medalha enquanto o critério vale; se o XP relacionado é estornado, a medalha sai.
- **Níveis por função, missões na interface.** Os limiares ficam em `gamification_thresholds()` (um lugar só, sem tabela); nomes dos níveis e textos das missões ficam em `src/features/gamification/constants.ts`. Uma missão está cumprida quando a medalha correspondente existe.
- **Desafios com condição de tipo fixo** (contratações concluídas, avaliações 4 ou 5 recebidas, propostas aceitas), meta de 1 a 100, bônus de 1 a 100 XP, duração máxima de 180 dias, sem início retroativo. O bônus é só mais um fato em `gamification_facts`, então herda estorno e unicidade.
- **Escrita só por funções.** Nenhum papel da API escreve nas tabelas; funções internas não são executáveis pela API; funções de administrador exigem `has_staff_access` (administrador com 2FA) e gravam auditoria.
- **Privacidade.** XP e nível só aparecem para o dono. Medalhas são públicas apenas com `is_public` escolhido pela pessoa e perfil público de `developer`.
- **Sem dependência nova.** Ícones do `lucide-react` que já estava no projeto.

## Consequências
- Cada fato novo executa algumas consultas extras (o sync recalcula tudo da pessoa). Aceito para o beta; se pesar, o sync pode virar incremental.
- Congelar uma conta suspende ganhos e estornos automáticos até descongelar.
- Fica para depois: conquistas, recompensa em medalha nos desafios, administração do catálogo de medalhas e gamificação para contratantes.
- O "perfil completo" usa bio e perfil público porque o perfil não tem habilidades por pessoa (D-70); ampliar exige nova decisão.
