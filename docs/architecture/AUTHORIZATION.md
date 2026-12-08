# Autenticação e autorização

**Referências:** `docs/product/PRD.md`, `docs/requirements/BUSINESS-RULES.md`, `docs/product/DECISIONS.md`.

## Princípios
- Autenticação identifica o usuário; autorização decide o que ele pode fazer.
- Nunca confiar em IDs, papéis ou ownership enviados pelo cliente.
- **O banco (RLS) é a barreira principal.** Com Supabase, o navegador pode chamar a API do banco diretamente; a checagem no servidor não protege contra isso. O servidor valida para segurança de UX, mensagens de erro e regras de negócio, mas não substitui o RLS.
- Dados acessados com o JWT do usuário. A service-role só roda em ambiente confiável de servidor, em módulo restrito, nunca no bundle do navegador.
- Menor privilégio. Acesso de staff a conteúdo de usuários é sempre auditado.
- Transições de estado e operações críticas (aceitar proposta, concluir contratação) ocorrem por funções transacionais no banco.

## Papéis
**Papel da conta** (D-02): `developer` ou `client`. Uma conta tem somente um.

**Staff** (D-14): administrador e moderador, com permissões distintas. Detalhes da matriz: Q13 (em aberto). Recomendação, não decidida: tratar staff como atribuição separada do papel da conta, para não misturar permissões de usuário e de operação.

**Relações por recurso** (não são papéis da conta): dono/autor, membro de equipe, participante de contratação ou conversa.

## Matriz preliminar
Colunas:
- **Visitante:** sem login.
- **Autenticado:** logado, sem vínculo com o recurso.
- **Dono/autor:** quem criou o recurso.
- **Membro/participante:** vinculado ao recurso (equipe, contratação, conversa).
- **Moderador / Administrador:** staff. "Auditado" significa que o acesso é registrado.

| Recurso | Visitante | Autenticado | Dono/autor | Membro/participante | Moderador | Administrador |
|---|---|---|---|---|---|---|
| Perfil de desenvolvedor | Campos públicos, conforme privacidade (D-06) | Campos públicos, conforme privacidade | Ler e editar o próprio | n/a | Moderar (escopo Q13) | Moderar (escopo Q13) |
| Perfil de `client` | Q6 | Q6 | Ler e editar o próprio | n/a | Moderar (Q13) | Moderar (Q13) |
| Projeto publicado | Ler campos públicos | Ler | Gerenciar | Ler se associado | Moderar | Moderar |
| Projeto em rascunho | Não | Não | Gerenciar | Não | Não por padrão | Auditado |
| Proposta | Não | Não | Autor: ler e editar a própria (individual ou da equipe, conforme Q7); dono do projeto: ler as do projeto | Membro da equipe proponente: conforme Q7 | Auditado, se denunciada | Auditado |
| Contratação | Não | Não | Partes: ler | Participantes: ler | Auditado, se denunciada | Auditado |
| Equipe | Q7 | Ler campos públicos, se houver (Q7) | Líder: gerenciar | Membro: ler | Moderar | Moderar |
| Assistente de IA (D-61) | Não | Só `client`: conversar e consultar o catálogo; salvar rascunho exige confirmação | Dono: o rascunho é um projeto `draft` comum | n/a | Não | Não |
| Catálogo de habilidades (D-64) | Ler | Ler | n/a | n/a | Ler | Ler; escrita só por migration/service role |
| Convite de equipe | Não | Destinatário: ler e responder | Líder: criar e cancelar | Conforme Q7 | Não | Auditado |
| Comentário em projeto | Q8 | Criar e ler, conforme Q8 | Autor: editar e remover o próprio | n/a | Remover | Remover |
| Conversa 1:1 | Não | Não | Participante: ler e escrever | Participante | **Não por padrão.** Via denúncia, auditado (Q8) | Idem moderador (Q8) |
| Conversa em grupo (após o lançamento) | Não | Não | Participante | Participante | Idem conversa 1:1 | Idem conversa 1:1 |
| Avaliação (após o lançamento) | Q10 | Q10 | Autor: criar uma vez por contratação concluída | Participante elegível: Q10 | Moderar | Moderar |
| Denúncia | Não | Criar | Autor: ler a própria | n/a | Ler e tratar (escopo Q13) | Ler e tratar |
| Painel de staff | Não | Não | n/a | n/a | Escopo Q13 | Escopo Q13 |
| Log de auditoria | Não | Não | Não | Não | Escopo Q13 | Ler |
| Gamificação: XP, nível e medalhas | Não | Não | Ler o próprio progresso; escolher quais medalhas mostrar | Não (só `developer` acumula, D-67) | Não | Ler tudo, estornar XP, congelar conta e gerenciar desafios (administrador com 2FA) |

A matriz é preliminar. Definir permissões exatas **por operação** (SELECT, INSERT, UPDATE, DELETE) antes de escrever policies RLS. As células marcadas com Q dependem de questões em aberto em `BUSINESS-RULES.md`.

## Autenticação
- Previsto: e-mail/senha, Google, GitHub, verificação de e-mail e 2FA (D-12).
- Lançamento: e-mail/senha e verificação de e-mail; 2FA obrigatório para staff (F-09).
- Após o lançamento: Google e GitHub (F-08); 2FA opcional para usuários.
- Telefone: verificação prevista (D-13), não obrigatória até a Q12 (F-10).
