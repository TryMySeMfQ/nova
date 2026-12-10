# ADR 0008: Tags de habilidades no perfil

**Status:** aceito (decisões D-73 a D-82). Migration `20261210100000_profile_skills.sql` criada e testada localmente; **ainda não aplicada** ao projeto remoto.  
**Data:** 2026-12-09  
Referências: `docs/specs/skills-tags.md`, `docs/architecture/DATABASE.md`, `docs/adr/0005-teams-moderation-chat.md`, `docs/adr/0007-gamification.md`.

## Contexto
Os desenvolvedores não têm como mostrar suas tecnologias, e quem monta equipe só convida por e-mail, sem saber quem tem a habilidade necessária. O catálogo `skills` já existe (D-64), mas só o assistente de IA o usa. `profile_skills` estava previsto em `DATABASE.md` e nunca foi criado (D-70 registra essa ausência).

## Decisões técnicas
- **Tag = habilidade do catálogo existente** (D-73). Reaproveitar `skills` evita um segundo vocabulário, duplicatas ("reactjs" e "React") e filtros que não casam. Alternativa descartada: tags livres, que exigiriam normalização e moderação.
- **Relação N:N simples**, `profile_skills(profile_id, skill_id)` com chave composta e `on delete cascade` nos dois lados. Sem nível de proficiência (D-74): evita dado não verificado com aparência de certificação.
- **Escrita só por função** `SECURITY DEFINER` (`set_profile_skills`), com identidade vinda de `auth.uid()`, validação de papel, de ids e do limite, e troca atômica do conjunto. A API não tem INSERT, UPDATE nem DELETE direto. Mesmo padrão de gamificação e convites.
- **Leitura pela RLS** reaproveitando a regra de visibilidade do perfil (D-06): tag segue o perfil, público para `developer` com `is_public`, sempre visível ao dono.
- **Convite por perfil** (`invite_to_team_by_profile`) como função irmã de `invite_to_team`, sem alterar a existente. Convites já são gravados por `invitee_id`, então o e-mail deixa de ser necessário nesse caminho; o caminho por e-mail e sua resposta uniforme (D-45) continuam como estão.
- **Listagem nova** `/desenvolvedores` (hoje só existe o perfil individual). Filtro executado no banco, paginado e limitado a poucas tags por consulta.
- **Sem dependência nova.**

- **Busca `SECURITY INVOKER` com filtro explícito de `is_public`.** Policies de equipe e convite permitem que colegas e convidados leiam perfis privados; confiar só na RLS vazaria esses perfis na busca. Funções `SECURITY INVOKER` não podem chamar `require_role` (só funções `SECURITY DEFINER` têm esse privilégio), então a busca de equipe usa a checagem de liderança.

## Consequências
- A D-78 (listagem só para logados) é garantida na interface, não no banco: `profiles` e `profile_skills` já são legíveis por visitantes pela API. Risco aceito, detalhado na spec.
- O assistente de IA e as tags compartilham o catálogo; ampliá-lo beneficia os dois, e removê-lo impacta os dois.
- A listagem é uma superfície nova de privacidade: precisa de testes de RLS para visitante, dono, outro usuário, liderança e moderador.
- Tags de projetos (`project_skills`) e sugestão automática ficam para depois (D-75); o desenho não impede, já que usa o mesmo catálogo.
- A regra de "perfil completo" (D-70) não muda neste trabalho; ampliá-la exige decisão própria e regra de transição para não estornar XP existente.
- Fica para depois: administração do catálogo por tela, nível de proficiência, verificação de habilidades.
