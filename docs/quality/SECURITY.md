# Segurança e privacidade

Referências: `docs/architecture/AUTHORIZATION.md`, `docs/requirements/BUSINESS-RULES.md`, `docs/product/DECISIONS.md`.

## Segredos e configuração
- Segredos em variáveis de ambiente locais; nunca versionar `.env.local`.
- `.env.example` só com nomes de variáveis e placeholders.
- Não usar `NEXT_PUBLIC_` para secrets.
- Service-role key somente em servidor, em módulo restrito.

## Dados e acesso
- RLS habilitada nas tabelas expostas, com policies específicas para SELECT, INSERT, UPDATE e DELETE.
- RLS é a barreira principal de acesso; o servidor complementa.
- Validar payloads no servidor.
- Proteger operações contra CSRF conforme o mecanismo usado.
- Sanitizar conteúdo exibido e tratar uploads.
- Limitar tamanho e tipo de arquivos.
- Registrar ações administrativas e alterações sensíveis.

## Idade e cadastro
- **Menores de 18 anos não podem se cadastrar** (D-01).
- No lançamento a idade é **autodeclarada** (D-13). Isso é **limitação conhecida e pendência jurídica**: não comprova a idade e não substitui verificação (G-03, Q11).
- O beta é aberto (D-16), o que aumenta a exposição a abuso e spam. Medidas de proteção devem ser definidas antes do beta aberto (rate limit, verificação de e-mail, moderação).

## Autenticação e identidade
- Previsto: e-mail/senha, Google, GitHub, verificação de e-mail e 2FA (D-12).
- Lançamento: e-mail/senha e verificação de e-mail. **2FA obrigatório para staff** (F-09).
- Após o lançamento: Google e GitHub (F-08) e 2FA opcional para usuários.
- Verificação por telefone: prevista (D-13), **não obrigatória** até a Q12 (F-10). Considerar abuso e custo de SMS.
- Mensagens genéricas para evitar enumeração de contas.
- Rate limit em login, cadastro, propostas, mensagens, comentários e denúncias.

## Perfis e privacidade
- Perfis de desenvolvedores são públicos por padrão, com controles de privacidade (D-06). Os controles precisam ser aplicados no banco, não só na interface. Considerar risco de raspagem de dados de perfis públicos.
- Minimizar coleta de dados pessoais e definir retenção (Q18).
- Preparar política de privacidade, termos de uso e canal de denúncia.
- Revisão LGPD e revisão jurídica antes do lançamento, incluindo direitos do titular e exclusão de conta (Q18).

## Chat e comentários
- Conversas só acessíveis a participantes, garantido por RLS. Autorização de canais Realtime alinhada ao RLS.
- Todo chat e comentário pode ser denunciado (F-01, D-11).
- Acesso de moderadores a conteúdo privado: **não por padrão**; apenas via denúncia e auditado (recomendação, Q8).
- Não registrar conteúdo de mensagens em logs.
- Anexos: limitar tipo e tamanho; verificar riscos de malware (Q8).
- Proteção contra spam e assédio: limite de mensagens e controle de quem pode iniciar conversa (Q8).

## Moderação e staff
- Administradores e moderadores têm permissões distintas (D-14, Q13).
- 2FA obrigatório para staff (F-09).
- Todo acesso de staff a conteúdo de usuário é registrado em log de auditoria.
- Definir como o primeiro administrador é criado, sem expor caminho público de elevação de privilégio (Q13).

## Avaliações e gamificação
- Mitigar manipulação de avaliações (contas falsas, conluio): só após contratação concluída, sem autoavaliação, com moderação (D-09).
- Gamificação (D-65 a D-70): XP só nasce de fatos verificados no banco, por funções internas; nenhum papel da API escreve nas tabelas; cada fato conta uma vez (chave única); fato que deixa de valer estorna o XP e a medalha; o administrador (com 2FA) estorna eventos ou congela contas com motivo e auditoria; XP e nível nunca são públicos, e medalhas só aparecem no perfil público se a pessoa escolher.

## Assistente de IA
Detalhes em `docs/specs/ai-assistant.md`.
- A chave do provedor e o segredo de confirmação são variáveis de servidor, nunca `NEXT_PUBLIC_`; a chamada ao modelo só acontece no backend.
- **A defesa contra prompt injection está no backend, não no prompt:** o modelo só tem uma tool de leitura; escrita só por token emitido pelo servidor, vinculado ao usuário e aos dados, de uso único e com validade; sessão do usuário e RLS; nunca a chave de serviço; saída validada por schema e sem link, marcação ou marcador secreto.
- Todo texto de usuário, histórico e resultado de tool é dado não confiável, dentro de `<untrusted_data>`.
- Logs estruturados sem texto do usuário, sem chaves e com usuário por hash. Retenção e acesso aos logs são os da hospedagem (definir com Q18).
- Limites por execução e por pessoa; limite de gasto configurado no provedor antes de abrir ao público.
- Risco aceito: limite de uso e uso único do token são em memória por instância; mitigado pela checagem de duplicata no banco e pelo limite de gasto.
- Cabeçalhos de segurança em `next.config.ts`, incluindo CSP **sem nonce** (bloqueia framing, plugins, `<base>`, formulário para outra origem e script, imagem ou conexão fora do site e do Supabase; **mantém `'unsafe-inline'` nos scripts**). **Pendente:** CSP com nonce, que exige renderização dinâmica e é incompatível com Partial Prerendering (`cacheComponents`); só vale a pena junto de uma decisão sobre abandonar o PPR.

## Pagamentos e fraude
- Sem pagamentos no lançamento (D-08). Não armazenar dados de cartão.
- Como acordos financeiros ocorrem fora da plataforma, os termos devem deixar claro que a Nova não é parte e alertar sobre golpes (Q2).
- Riscos a tratar com moderação e denúncia: propostas falsas, exploração de iniciantes, trabalho não remunerado.
