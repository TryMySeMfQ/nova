# Especificação: equipes, denúncias, comentários e chat (Fases 4, 5 e 6)

**Status:** **aprovada em 2026-12-02 (D-44 a D-54) e implementada**, com migrations **aplicadas** (2026-12-07) ao projeto remoto. Ver `docs/adr/0005-teams-moderation-chat.md`.
Referências: `docs/product/DECISIONS.md` (D-03, D-04, D-11, D-14, F-01 a F-04), `docs/specs/contracting.md`, `docs/architecture/AUTHORIZATION.md`.

## 1. Escopo
**Inclui:** equipes e convites; projetos e propostas de equipe e a contratação delas; denúncias e painel de moderação; comentários em projetos; chat privado 1:1 ligado a propostas; auditoria.
**Fica de fora (já aprovado, fase posterior):** chat em grupo (F-03), notificações e avaliações (F-06), tempo real, anexos, edição de comentários e mensagens, dissolver equipe, painel de métricas de moderação.

## 2. Equipes (Fase 4)
- Um `developer` cria a equipe e vira liderança e primeiro integrante. Máximo de **10** integrantes (D-44). Uma pessoa pode estar em várias equipes.
- **Convite** por e-mail, só para contas `developer` existentes. A resposta da tela é a mesma exista ou não a conta (sem enumeração de contas, D-45). Vale **7 dias**; convite vencido não pode ser aceito e não bloqueia um novo.
- Estados do convite: `pending`, `accepted`, `declined`, `cancelled` (vencido é calculado pela data).
- Integrante sai sozinho; a liderança remove integrantes, mas não pode ser removida.
- **Modalidade do projeto** (D-46): `individual` (padrão) ou `team`, escolhida enquanto `draft` ou `rejected`. Propostas individuais só em projeto individual; de equipe só em projeto de equipe.
- **Proposta de equipe** (D-47): só a liderança, em nome da equipe; uma proposta ativa por liderança e projeto.
- **Transferência de liderança** (issue #10, D-109): só a liderança atual pede, para um integrante atual da equipe; a pessoa precisa **aceitar** (como no convite) em até **7 dias**. Um pedido pendente por equipe: um novo substitui o anterior; a liderança pode cancelar. Aceitar troca `leader_id` na mesma transação; a liderança anterior continua como integrante. Pedido e aceite vão para a auditoria e a outra parte é notificada. **Contratações ativas seguem a nova liderança:** quem confirma, cancela e gerencia tarefas pela equipe é a liderança **atual** (antes: o autor da proposta). O instantâneo das condições e a lista de participantes não mudam (D-48). **Trava:** o pedido só é aceito para quem já participa de **todas** as contratações ativas da equipe (quem entrou depois não está na contratação e ninguém mais poderia agir nela); a regra é checada de novo no aceite.
- **Aceitar** proposta de equipe contrata todos os integrantes **naquele momento** (D-48); mudanças posteriores na equipe não alteram a contratação. O instantâneo das condições inclui o nome da equipe. Todos os integrantes leem a contratação; **só a liderança** confirma conclusão e cancela.

## 3. Denúncias e moderação (Fase 5)
- Alvos: perfil, projeto, proposta, comentário e mensagem (D-49). Quem denuncia precisa poder ver o alvo; não se denuncia a si mesmo. Proposta só é denunciada pelo contratante dono do projeto. Uma denúncia aberta por denunciante e alvo; no máximo 20 abertas por pessoa.
- Motivos: spam, ofensa, golpe, conteúdo impróprio, outro.
- **Decisão da staff** (D-51), com 2FA e nota de 10+ caracteres: arquivar, resolver (sem mudar conteúdo), ocultar comentário, retirar projeto do ar (cancela e retira propostas; bloqueado se houver contratação ativa). Tudo vai para o `audit_log`.
- **Chat** só é lido pela moderação por uma denúncia aberta sobre uma de suas mensagens, e **cada leitura é auditada** (D-53).
- Administrador lê a auditoria (`/admin/auditoria`); moderador não.

## 4. Comentários (Fase 6)
- Usuários logados leem e escrevem em projetos `published` (leem também em `in_progress` e `completed`). 1 a 1000 caracteres, texto simples, máximo de 5 por minuto (D-50). O autor apaga o seu (exclusão lógica). Ocultar é ação da moderação.
- Visitantes não leem comentários.

## 5. Chat (Fase 6)
- Conversa 1:1 **só em torno de uma proposta** (D-52): entre o contratante dono do projeto e o autor da proposta (a liderança, em proposta de equipe). Uma conversa por proposta.
- Mensagens de 1 a 2000 caracteres, até 20 por minuto. Encerra (só leitura) quando a proposta sai de `pending`, `shortlisted` ou `accepted`.
- Só as duas partes leem. Sem tempo real: atualiza ao abrir ou recarregar a página (D-54).
- A tela avisa para nunca enviar dinheiro, senhas ou dados de cartão.

## 6. Critérios de aceite (resumo; os casos completos estão nos testes)
- Convidar um e-mail sem conta ou de contratante não cria convite nem revela nada.
- O 11º integrante é recusado, no convite e na aceitação.
- Membro não liderança não propõe, não confirma e não cancela por equipe.
- Transferência de liderança só com aceite da pessoa indicada; depois dela, a liderança anterior perde os poderes de liderança e a nova age nas contratações ativas.
- Visitante e outro usuário não leem equipe, convite, conversa, contratação nem denúncia alheia.
- Moderador sem 2FA não lê denúncias nem conversas; moderador com 2FA não lê conversa sem denúncia aberta.
- Cada decisão e cada leitura de chat aparecem na auditoria.

## 7. Riscos
- **Sem tempo real nem notificações:** a outra parte só vê novidades ao voltar à página.
- **Limites de envio** são por minuto no banco, não substituem um rate limit de borda (IP).
- **Conteúdo privado e LGPD:** retenção e exclusão de conversas dependem de Q18 (jurídico).
- **Concorrência** do limite de 10 integrantes e das vagas depende de bloqueio de linha; testar com duas conexões no banco remoto.
- **Liderança única:** a transferência (D-109) resolve a saída planejada da liderança; se ela sumir sem passar o cargo, a equipe continua sem quem confirme conclusão (não há transferência forçada pela moderação).
- **Conversas e propostas em andamento da transferência:** o chat de uma proposta e a própria proposta continuam em nome de quem a enviou (D-52); só contratações já ativas passam para a nova liderança. Uma proposta pendente aceita depois da troca já nasce com a liderança nova no lado da equipe, mas o chat continua com a pessoa que propôs.
