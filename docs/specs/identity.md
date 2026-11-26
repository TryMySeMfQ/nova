# Especificação: identidade (cadastro, login e perfil)

**Status:** implementada. Referências: `docs/product/DECISIONS.md` (D-01, D-02, D-06, D-12, D-13, F-08, F-09, F-10), `docs/requirements/BUSINESS-RULES.md`, `docs/architecture/AUTHORIZATION.md`, `docs/quality/SECURITY.md`.

## 1. Escopo
Inclui: cadastro por e-mail e senha com confirmação de e-mail, login, recuperação de senha, perfil (nome de exibição, bio, visibilidade) e perfil público de desenvolvedor.
Não inclui (continuam aprovados, em fase posterior): Google e GitHub (F-08), 2FA (F-09), verificação por telefone (F-10), foto, habilidades e portfólio, avatar, papéis de staff, edição do e-mail, exclusão de conta.

## 2. Premissas adotadas (decisões aprovadas)
Aprovadas em 2026-11-27 (D-27, D-28, D-29). A pendência jurídica da idade autodeclarada permanece (G-03).

| Questão | Premissa adotada | Onde está no código |
|---|---|---|
| Q1 | Uma conta por pessoa. O papel (`developer` ou `client`, D-02) é escolhido no cadastro e **não pode ser alterado pelo usuário**. Uma mesma pessoa não consegue criar duas contas com o mesmo e-mail. Não há bloqueio contra e-mails diferentes. | Migration (privilégio de coluna), `signUpSchema` |
| Q6 | Perfil de desenvolvedor público por padrão (D-06), com controle público/privado. Perfil de `client` nunca é público. Campos públicos: nome de exibição, bio e data de entrada. Páginas de perfil com `noindex`. | Migration (policies e `CHECK`), `profile-form.tsx` |
| Q11 | Declaração de 18 anos marcada no cadastro e aceite dos termos. Registrados com data e versão. **É autodeclaração e não comprova idade.** | `profile_private`, gatilho `handle_new_user` |
| Q12 | Telefone **não** é pedido. Só e-mail e senha, com e-mail confirmado antes do primeiro login (configuração do projeto Supabase). | Supabase Auth |
| Senha | Mínimo de 10 e máximo de 72 caracteres (limite do bcrypt). Valor escolhido sem decisão de produto. | `constants.ts` |
| Termos | Texto provisório, sem validade jurídica, em `/termos` e `/privacidade`. Versão registrada: `provisoria-2026-11-26`. | `src/app/termos`, `src/app/privacidade` |

## 3. Histórias e critérios de aceite

**H1. Como visitante, quero criar uma conta para usar a Nova.**
- Dado que preencho nome, e-mail válido, senha de 10+ caracteres, escolho um papel e marco a declaração de 18 anos e o aceite dos termos, quando envio, então vejo a mensagem de que um link de confirmação foi enviado e nenhuma sessão é criada.
- Dado que deixo a declaração de 18 anos desmarcada, quando envio, então vejo o erro ao lado do campo, o foco vai para o alerta e nada é enviado ao Supabase.
- Dado que uso um e-mail já cadastrado, quando envio, então recebo **a mesma mensagem** de sucesso (sem revelar que o e-mail existe).
- Dado que chamo a API do Supabase diretamente sem a declaração de 18 anos ou com um papel inválido, então o banco rejeita o cadastro.

**H2. Como usuário, quero confirmar meu e-mail e entrar.**
- Dado o link do e-mail, quando clico, então sou levado para `/perfil` já autenticado.
- Dado um link inválido ou expirado, então vou para `/entrar` com uma mensagem clara.
- Dado e-mail não confirmado, quando tento entrar, então vejo que preciso confirmar o e-mail.
- Dado e-mail inexistente ou senha errada, então vejo **a mesma mensagem** "E-mail ou senha incorretos."
- O parâmetro `next` só aceita caminhos do próprio site (sem redirecionamento aberto).

**H3. Como usuário, quero recuperar minha senha.**
- Dado qualquer e-mail válido, quando peço o link, então vejo sempre a mesma mensagem, exista ou não a conta.
- Dado um link válido, quando defino nova senha (10+, confirmação igual), então a senha muda. Sem sessão, a página explica que o link expirou.

**H4. Como usuário autenticado, quero editar meu perfil.**
- Sem sessão, `/perfil` redireciona para `/entrar` e volta depois do login.
- Posso alterar nome (2 a 80), bio (até 500) e, se desenvolvedor, a visibilidade pública.
- O servidor usa a identidade da sessão e ignora qualquer `id` ou `role` enviado pelo formulário.

**H5. Como visitante, quero ver o perfil público de um desenvolvedor.**
- Perfil público de desenvolvedor aparece. Perfil privado, de `client`, ou id inexistente ou malformado mostram "Página não encontrada".

## 4. Modelo de dados e RLS
Migration: `supabase/migrations/20261126180000_identity_profiles.sql`.

| Tabela | Leitura | Escrita |
|---|---|---|
| `profiles` | Visitantes e usuários: apenas `role = 'developer' AND is_public`. Dono: sempre o próprio. | UPDATE só pelo dono, só nas colunas `display_name`, `bio`, `is_public`. **Sem INSERT nem DELETE.** `role` e `id` imutáveis. |
| `profile_private` | Só o dono, de si mesmo. Visitantes sem acesso. | Ninguém pela API. |

- Perfis são criados só pelo gatilho `handle_new_user` (`SECURITY DEFINER`, `search_path` fixo, não chamável pela API). Ele **rejeita** cadastro sem `age_declared = true`, com papel inválido, nome fora de 2 a 80 ou sem versão dos termos.
- `CHECK`: só `developer` pode ter `is_public = true`.
- Privilégios padrão do Supabase são revogados antes de conceder só o necessário.

### Como desfazer (rollback)
Em ambiente de desenvolvimento, sem dados reais:
```sql
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop table if exists public.profile_private;
drop table if exists public.profiles;
drop function if exists public.set_updated_at();
drop type if exists public.account_role;
```
Em qualquer ambiente com dados, desfazer exige **nova migration** e decisão sobre os dados. Migration já aplicada nunca é editada.

## 5. Segurança
- Identidade vem de claims JWT validadas no servidor, nunca do corpo da requisição.
- RLS no banco é a barreira principal. As Server Actions validam com Zod e a sessão.
- Mensagens genéricas contra enumeração de contas (cadastro, login e recuperação).
- O link do e-mail usa `NEXT_PUBLIC_SITE_URL` e nunca o cabeçalho `Host`.
- Chave secreta (`service-role`) não é usada em nenhum fluxo desta etapa.
- Cabeçalhos anti-cache nas respostas que gravam cookies de sessão (proxy).

### Lacunas conhecidas
- **Sem rate limit próprio.** Valem só os limites embutidos do Supabase Auth. O armazenamento de rate limit ainda não foi decidido.
- **E-mail:** o servidor embutido do Supabase envia poucos e-mails por hora. Para o beta aberto é preciso provedor próprio.
- **Idade autodeclarada**, sem verificação (Q11, pendência jurídica).
- **Cadastro por Google/GitHub no futuro:** o gatilho rejeita cadastros sem os metadados exigidos. Ao implementar F-08, o gatilho precisará de uma nova migration.
- **Senhas vazadas:** a proteção contra senhas comprometidas (HIBP) depende de configuração do Supabase.
- **Termos e privacidade** sem validade jurídica.

## 6. Configuração necessária no Supabase (painel do projeto de dev)
1. **Authentication → URL Configuration:** *Site URL* `http://localhost:3000`. Em *Redirect URLs*, adicionar `http://localhost:3000/**`.
2. **Authentication → Providers → Email:** manter "Confirm email" ligado.
3. Opcional: em *Password security*, exigir senha mínima e ativar a verificação de senhas vazadas, se o plano permitir.
4. Em `.env.local`, `NEXT_PUBLIC_SITE_URL` é opcional em desenvolvimento (padrão `http://localhost:3000`) e **obrigatória em produção**.

## 7. Como validar
- Automático: `npm run check`, `npm run e2e` (inclui WCAG com axe) e, depois de aplicar a migration, `npm run test:rls`.
- Manual (precisa de e-mail real): cadastrar, confirmar pelo link, entrar, editar perfil, alternar visibilidade, abrir o perfil público em janela anônima, pedir recuperação de senha, sair.
- Acessibilidade manual ainda necessária: leitor de tela e navegação só por teclado em todos os formulários.
