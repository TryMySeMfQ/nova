# Especificação: avaliações e notificações (pós-lançamento imediato, F-06)

**Status:**
- **Avaliações:** aprovadas em 2026-12-02 (D-57 a D-60) e implementadas, com migrations **aplicadas** (2026-12-07) ao projeto remoto.
- **Notificações:** o banco já tem a tabela e os gatilhos (D-55 e D-56 são citados na migration), mas **não há decisão aprovada nem tela**. Ver a seção 6. Não avançar além do banco antes da aprovação.

Referências: `docs/product/DECISIONS.md` (D-09, F-06, D-54, D-57 a D-60), `docs/specs/contracting.md`, `docs/specs/teams-moderation-chat.md`, `docs/architecture/AUTHORIZATION.md`, `docs/quality/SECURITY.md` (Avaliações e gamificação).

## 1. Escopo
**Inclui:** avaliações bilaterais de contratações concluídas, exibição no perfil público do desenvolvedor, denúncia e ocultação pela moderação.
**Fica de fora:** resposta pública a uma avaliação, edição de avaliação, avaliação entre integrantes de uma equipe, ranking, gamificação (`docs/specs/gamification.md`), notificações (seção 6).

## 2. Quem avalia quem (D-57)
- Só quando a contratação está `completed`.
- O **contratante** avalia **cada desenvolvedor** contratado (em contratação de equipe, cada integrante contratado naquele momento, D-48).
- Cada **desenvolvedor contratado** avalia o **contratante**.
- Integrantes de uma mesma equipe **não** se avaliam. Ninguém se avalia.
- Contratação cancelada não gera avaliação.

## 3. Conteúdo e prazo (D-58, D-59)
- Nota inteira de **1 a 5** e comentário opcional de até **1000 caracteres**, texto simples.
- Uma avaliação por pessoa avaliada em cada contratação. **Não pode ser editada nem apagada** pelo autor.
- **Janela de 14 dias** a partir de `completed_at`. Depois dela não é possível avaliar.
- **Publicação simultânea:** uma avaliação fica visível só para o autor até que a pessoa avaliada também avalie quem a avaliou, ou até a janela terminar. Isso evita retaliação.
- Sem resposta pública.

## 4. Exibição (D-60)
- **Contratação concluída** (`/contratacoes/[id]`): formulário para cada pessoa que ainda falta avaliar, enquanto a janela está aberta; a avaliação enviada; as avaliações recebidas já publicadas; aviso quando o prazo terminou sem avaliação.
- **Perfil público do desenvolvedor** (`/desenvolvedores/[id]`): média, quantidade e as últimas avaliações **publicadas e não ocultas**, sem identificar o autor. Só para perfis públicos; um perfil privado não expõe avaliações.
- Estados: carregando (skeleton da página), vazio (sem avaliações), erro (mensagens de `messageForDbError`) e sucesso (confirmação com o aviso de publicação).

## 5. Moderação e segurança
- A pessoa avaliada pode **denunciar** uma avaliação publicada sobre ela (alvo `review`, D-49). A staff, com 2FA, pode **ocultar** (`hide_review`), arquivar ou resolver, tudo auditado (D-51).
- Nenhum papel de API escreve em `reviews`: a escrita é só pela função `submit_review`, que revalida contratação, participação, janela, destinatário e nota. RLS controla a leitura: autor, pessoa avaliada (quando publicada), público (perfil público de desenvolvedor, quando publicada e não oculta) e staff.
- **Risco aceito (D-37):** a conclusão por confirmação mútua não impede conluio entre duas contas para trocar boas notas. Mitigações: só contratações concluídas, sem autoavaliação, denúncia e ocultação pela moderação. Detecção de abuso fica para depois.

## 6. Notificações (pendente de aprovação)
- A migration `20261203110000_notifications.sql` cria `notifications` e gatilhos para proposta, pré-seleção, aceite, rejeição, confirmação, conclusão e cancelamento, mensagem de chat, convite de equipe e denúncia decidida. Leitura só das próprias; marcar como lida por função; links só internos.
- **Pendências:** aprovar o escopo (D-55 e D-56), decidir o canal (apenas dentro do app primeiro, Q21), criar a tela `/notificacoes` e o indicador no menu. O avisar sobre avaliações recebidas e sobre o fim da janela também entra nessa decisão.

## 7. Testes
- Banco (PGlite): `tests/db/reviews-notifications.db.test.ts` (quem avalia, janela, publicação simultânea, resumo da nota, denúncia e ocultação).
- Unitários: `tests/unit/reviews-ui.test.tsx` (janela, schema, estrelas acessíveis, seções da contratação e do perfil).
- E2E: pendente até as migrations serem aplicadas ao banco remoto.
