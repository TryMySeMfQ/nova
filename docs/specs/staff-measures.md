# Especificação: medidas de staff (advertências e afins)

**Status:** aprovada em conversa 2026-12-12 (D-100), implementada (migration `20261218100000_staff_measures.sql`).
Origem: seção 3.5 ("Sistema de advertências") da especificação de Moderação fornecida pelo responsável do produto.
Referências: `docs/specs/teams-moderation-chat.md` (denúncias, D-49 a D-54), `docs/architecture/AUTHORIZATION.md`.

## 1. Escopo desta versão

**Inclui:** registrar uma medida (orientação, advertência, restrição temporária, suspensão temporária,
encaminhamento ao administrador) aplicada a uma conta, com justificativa, responsável, data, evidências
(opcional) e prazo (obrigatório para restrição e suspensão); o usuário afetado vê o histórico e pode
contestar em texto; tudo auditado.

**Fica de fora (não decidido, próxima fase):**
- **Enforcement real.** Esta versão não bloqueia login, propostas, projetos nem mensagens durante uma
  restrição ou suspensão — é só registro e exibição. Aplicar o bloqueio de verdade exige revisar cada
  fluxo do app (login, criar proposta, publicar projeto, enviar mensagem etc.) e é uma decisão própria,
  maior, por causa do risco de travar a conta errada ou no momento errado.
- ~~**Múltiplos status de denúncia**~~ **(feito na issue #16, D-111):** o modelo de denúncia continua `open` →
  `resolved`/`dismissed` (D-51); "em análise", "aguardando informações" e "encaminhada" são um campo
  informativo separado, e "urgente" é derivado do motivo "Golpe ou fraude". Ver `teams-moderation-chat.md`, seção 3.
- **Conflitos e Recursos** como central própria (disputas financeiras, recursos formais): a contestação
  aqui é só um campo de texto lido pela moderação, sem fluxo de decisão sobre ela.
- **Atividade da moderação para o moderador:** `audit_log` continua só para administrador (decisão
  existente, não alterada aqui).

## 2. Quem aplica o quê

- **Orientação, advertência, encaminhamento ao administrador:** qualquer staff (moderador ou
  administrador) com sessão 2FA.
- **Restrição temporária, suspensão temporária:** só administrador com 2FA, mesmo que nada mais no app
  ainda aplique o bloqueio de fato — o peso da medida justifica o nível mais alto desde já.

## 3. Regras

- Justificativa obrigatória, 10 a 1000 caracteres (mesmo padrão de `resolve_report`).
- Evidências: texto livre, opcional, até 1000 caracteres.
- Prazo (`expires_at`): obrigatório para restrição e suspensão; nos demais, não existe.
- Staff não aplica medida a si mesmo.
- Uma contestação por medida (a primeira escrita vale); a pessoa afetada só contesta a sua própria.
- Toda aplicação e toda contestação vão para o `audit_log`.

## 4. Telas

- `/moderacao/denuncias/[id]`: ao analisar denúncia de perfil, mostra o histórico de medidas da pessoa
  denunciada e o formulário para aplicar uma nova, já ligada à denúncia (`report_id`).
- `/moderacao/medidas`: histórico completo, para qualquer staff.
- `/conta/medidas`: medidas recebidas pela própria pessoa, com a contestação.
